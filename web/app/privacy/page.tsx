import type { Metadata } from 'next';
import { SiteHeader } from '@/components/Chrome';

export const metadata: Metadata = { title: '개인정보 처리방침' };

export default function PrivacyPage() {
  return (
    <>
      <SiteHeader />
      <main className="page section" style={{ maxWidth: 720, lineHeight: 1.7, fontSize: 15 }}>
        <h1 style={{ fontSize: 24 }}>개인정보 처리방침</h1>
        <p>편의점 신상모아는 회원가입을 받지 않으며, 이름·연락처 같은 개인정보를 수집하지 않아요.</p>
        <h2 style={{ fontSize: 18 }}>브라우저에 저장하는 정보</h2>
        <p>찜한 신상, 입맛 설문 답변, 최근 검색어는 이 브라우저의 저장소(localStorage)에만 저장돼요. 서버로 보내지 않고, 브라우저 데이터를 지우면 함께 사라져요.</p>
        <h2 style={{ fontSize: 18 }}>이용 통계</h2>
        <p>인기 순위를 계산하기 위해 상품 조회·찜·외부 링크 클릭 수를 익명으로 집계해요. 개인을 알아볼 수 없도록 하루 단위로 바뀌는 무작위 값만 함께 저장해요. 입맛 설문은 유형(예: 바삭단짠파)만 익명으로 집계해요.</p>
        <h2 style={{ fontSize: 18 }}>문의</h2>
        <p>권리자 요청과 개인정보 문의는 화면 하단의 &lsquo;권리자 요청&rsquo; 메일로 보내 주세요. 24시간 안에 처리해요.</p>
        <p className="muted">이 문서는 초안이에요. 정식 출시 전에 법률 검토를 받아 확정해요.</p>
      </main>
    </>
  );
}
