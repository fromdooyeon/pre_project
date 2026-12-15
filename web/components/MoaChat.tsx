'use client';
import { useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { MOA, MoaBubble, ProductCard, TasteOption, Button } from './ui';
import { sendEvent, useTaste } from '@/lib/client';
import {
  FLAVOR_OPTIONS, KIND_OPTIONS, MAX_KINDS, PURPOSE_OPTIONS, SPICY_OPTIONS, TEXTURE_OPTIONS,
  profileKey, recommend, typeName, type Flavor, type Option, type TasteAnswers, type Texture,
} from '@/lib/taste';
import type { Product, Purpose, TasteKind } from '@/lib/types';

type Draft = { kinds: TasteKind[]; flavor?: Flavor; texture?: Texture; spicy?: number; purpose?: Purpose };
type Pose = keyof typeof MOA;

interface Question {
  q: string;
  hint: string;
  pose: Pose;
  multi?: boolean;
  options: Option<string | number>[];
  get: (d: Draft) => string | number | (string | number)[] | undefined;
  set: (d: Draft, v: string | number) => Draft;
}

const QUESTIONS: Question[] = [
  { q: '오늘은 뭐가 땡겨?', hint: `최대 ${MAX_KINDS}개까지 골라줘`, pose: 'idea', multi: true, options: KIND_OPTIONS,
    get: (d) => d.kinds,
    set: (d, v) => {
      const k = v as TasteKind;
      const kinds = d.kinds.includes(k) ? d.kinds.filter((x) => x !== k) : d.kinds.length < MAX_KINDS ? [...d.kinds, k] : d.kinds;
      return { ...d, kinds };
    } },
  { q: '좋아! 맛은 어느 쪽이 끌려?', hint: '하나만 골라줘', pose: 'idea', options: FLAVOR_OPTIONS, get: (d) => d.flavor, set: (d, v) => ({ ...d, flavor: v as Flavor }) },
  { q: '식감은 어떤 게 좋아?', hint: '하나만 골라줘', pose: 'idea', options: TEXTURE_OPTIONS, get: (d) => d.texture, set: (d, v) => ({ ...d, texture: v as Texture }) },
  { q: '매운 건 어디까지 괜찮아?', hint: '솔직하게 골라줘, 너무 매운 건 빼줄게', pose: 'search', options: SPICY_OPTIONS, get: (d) => d.spicy, set: (d, v) => ({ ...d, spicy: v as number }) },
  { q: '마지막! 언제 먹을 거야?', hint: '하나만 골라줘', pose: 'love', options: PURPOSE_OPTIONS, get: (d) => d.purpose, set: (d, v) => ({ ...d, purpose: v as Purpose }) },
];

const labelOf = (q: Question, d: Draft) => {
  const v = q.get(d);
  const vals = Array.isArray(v) ? v : v === undefined ? [] : [v];
  return vals.map((x) => q.options.find((o) => o.value === x)?.label ?? String(x)).join(', ');
};

const toAnswers = (d: Draft): TasteAnswers | null =>
  d.kinds.length && d.flavor && d.texture && d.spicy !== undefined && d.purpose
    ? { kinds: d.kinds, flavor: d.flavor, texture: d.texture, spicy: d.spicy, purpose: d.purpose }
    : null;

export default function MoaChat({ products, onClose }: { products: Product[]; onClose?: () => void }) {
  const { answers: saved, save } = useTaste();
  const [step, setStep] = useState(saved ? 5 : 0); // 0..4 questions, 5 = result
  const [draft, setDraft] = useState<Draft>(saved ?? { kinds: [] });
  const [typing, setTyping] = useState(true);
  const timers = useRef<ReturnType<typeof setTimeout>[]>([]);
  const msgs = useRef<HTMLDivElement>(null);

  const later = (fn: () => void, ms: number) => timers.current.push(setTimeout(fn, ms));
  useEffect(() => {
    later(() => setTyping(false), saved ? 700 : 1000);
    const t = timers.current;
    return () => t.forEach(clearTimeout);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    const el = msgs.current;
    if (el) el.scrollTo({ top: el.scrollHeight, behavior: 'smooth' });
  });

  const advance = (d: Draft) => {
    const next = step + 1;
    setStep(next);
    setTyping(true);
    later(() => {
      setTyping(false);
      if (next === 5) {
        const a = toAnswers(d);
        if (a) {
          save(a);
          sendEvent(null, 'taste_profile', `${profileKey(a)}|${a.kinds.join(',')}`);
        }
      }
    }, next === 5 ? 1500 : 850);
  };

  const q = QUESTIONS[Math.min(step, 4)];
  const value = q.get(draft);
  const has = Array.isArray(value) ? value.length > 0 : value !== undefined;
  const answers = toAnswers(draft);
  const matches = useMemo(() => (step === 5 && answers ? recommend(products, answers, 4, 4) : []), [step, answers, products]);
  const asking = step < 5 && !typing;
  const done = step === 5 && !typing;

  const pick = (v: string | number) => {
    if (typing) return;
    const d = q.set(draft, v);
    setDraft(d);
    if (!q.multi) later(() => advance(d), 320);
  };

  const restart = () => {
    save(null);
    setDraft({ kinds: [] });
    setStep(0);
    setTyping(true);
    later(() => setTyping(false), 900);
  };

  const top = matches.find((m) => !m.similar);

  return (
    <div className="chat">
      <div className="chat-head">
        {onClose ? (
          <button type="button" className="icon-btn" aria-label="닫기" onClick={onClose}>
            <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18" /></svg>
          </button>
        ) : (
          <Link href="/" className="icon-btn" aria-label="홈으로">
            <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M15 5l-7 7 7 7" /></svg>
          </Link>
        )}
        <div className="title">
          <b>모아의 입맛 찾기</b>
          <div className="chat-bar"><i style={{ width: `${Math.min(step, 5) * 20}%` }} /></div>
        </div>
        <span className="chat-step">{step >= 5 ? '완료' : `${step + 1} / 5`}</span>
      </div>

      <div className="chat-msgs" ref={msgs} aria-live="polite">
        <div className="pop-in"><MoaBubble pose="cheer">안녕! 난 신상 찾는 모아야. 다섯 개만 물어볼게, 30초면 끝나!</MoaBubble></div>
        {QUESTIONS.slice(0, Math.min(step, 5)).map((qq, k) => (
          <div key={k} style={{ display: 'contents' }}>
            <div className="pop-in"><MoaBubble pose={qq.pose}>{qq.q}</MoaBubble></div>
            <div className="chat-user slide-in">{labelOf(qq, draft)}</div>
          </div>
        ))}
        {typing && (
          <div className="chat-typing pop-in">
            <img className="bob" src={step >= 5 ? MOA.search : MOA.idea} alt="" />
            <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
              <div className="typing-dots" aria-label="모아가 입력 중"><span /><span /><span /></div>
              {step >= 5 && <span className="muted">모아가 네 입맛 신상을 고르는 중</span>}
            </div>
          </div>
        )}
        {asking && (
          <>
            <div className="pop-in"><MoaBubble pose={q.pose}>{q.q}</MoaBubble></div>
            <span className="chat-hint pop-in">{q.hint}</span>
          </>
        )}
        {done && answers && (
          <>
            <div className="pop-in"><MoaBubble pose="cheer">찾았다! 너는 이런 입맛이야.</MoaBubble></div>
            <div className="chat-result rise">
              <small>내 입맛 유형</small>
              <strong>{typeName(answers)}</strong>
              <span style={{ fontSize: 13, lineHeight: '19px' }}>{labelOf(QUESTIONS[0], draft)} 중에서 네 입맛에 맞는 신상을 골라봤어.</span>
            </div>
            <div className="pop-in">
              <MoaBubble pose="love">
                {top ? `이거 완전 네 입맛이야! 1등은 ${top.product.name}, 일치율 ${top.match}%.` : '고른 종류에서 딱 맞는 신상이 아직 없어. 대신 인기 있는 걸 골라봤어.'}
              </MoaBubble>
            </div>
            <div className="grid-2">
              {matches.map((m, k) => (
                <div key={m.product.id} className="rise" style={{ animationDelay: `${200 + k * 110}ms` }}>
                  <ProductCard product={m.product} match={m.similar ? undefined : m.match} />
                </div>
              ))}
            </div>
            <p className="muted rise" style={{ margin: 0, lineHeight: '17px', animationDelay: '500ms' }}>
              일치율은 맛 · 식감 · 매운 정도 · 먹는 때가 얼마나 맞는지로 계산해요.
            </p>
          </>
        )}
      </div>

      <div className="chat-foot">
        {asking && (
          <>
            <div className="chat-opts">
              {q.options.map((o, k) => {
                const sel = Array.isArray(value) ? (value as (string | number)[]).includes(o.value) : value === o.value;
                return (
                  <div key={String(o.value)} className="rise" style={{ animationDelay: `${k * 55}ms` }}>
                    <TasteOption selected={sel} sub={o.sub} onClick={() => pick(o.value)}>{o.label}</TasteOption>
                  </div>
                );
              })}
            </div>
            <div className="chat-actions">
              <Button variant="quiet" disabled={step === 0} onClick={() => setStep((s) => Math.max(0, s - 1))} style={{ width: 96 }}>이전</Button>
              {q.multi ? (
                <Button variant="primary" block disabled={!has} onClick={() => advance(draft)}>다음</Button>
              ) : (
                <span className="note">하나 고르면 바로 넘어가요</span>
              )}
            </div>
          </>
        )}
        {typing && <span className="muted" style={{ alignSelf: 'center', fontSize: 13, paddingBottom: 14 }}>모아가 생각하는 중이에요</span>}
        {done && (
          <div className="chat-done rise">
            <Link href="/#reco" className="btn-link" onClick={onClose}>내 입맛 신상 보러 가기</Link>
            <div className="chat-done-row">
              <button type="button" className="chat-text-btn" onClick={() => setStep(4)}>← 이전 질문</button>
              <button type="button" className="chat-text-btn" onClick={restart}>다시 테스트하기</button>
              {onClose ? (
                <button type="button" className="chat-text-btn" onClick={onClose}>닫기 ✕</button>
              ) : (
                <Link href="/" className="chat-text-btn">홈으로</Link>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
