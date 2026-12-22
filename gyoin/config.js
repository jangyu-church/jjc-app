/*
 * 장유중앙교회 교인앱 설정 (여기만 고치면 됩니다)
 * - GAS_URL     : 구글 Apps Script 웹앱 배포 주소 (…/exec). 배포 후 여기에 붙여 넣으세요.
 *                 비어 있으면 '연습 모드'로 동작합니다(구글 시트에 저장되지 않음).
 * - 사역자·목회자 PIN은 이 파일에 적지 않습니다. 구글 시트 메뉴 「교인앱 관리」에서 정하고 서버(Apps Script)만 확인합니다. GUIDE.md 3번.
 * - MOKJANGS    : 처음 등록할 때 고르는 소속 목록 (목장 + 교역자)
 * - LOCATIONS   : QR의 loc 값 → 화면에 보일 이름
 */
window.JJC_CONFIG = {
  CHURCH_NAME: "장유중앙교회",
  GREETING_SUNDAY: "오늘도 은혜로운 예배 되세요!",      // 주일에 보이는 인사 멘트 (여기만 고치면 바뀝니다)
  GREETING_WEEKDAY: "오늘도 주님 안에서 평안하세요.",   // 평일·토요일에 보이는 인사 멘트
  CARD_VERIFY: true,    // 교인 카드 "교회 확인" 기능. 준비되면 true 로 바꾸고 올리면 켜집니다.
  CARDS_LOOKUP: true,   // 교적부(memberCards)에서 내 이름·사진 불러오기 (읽기 전용)
  FIREBASE_CARDS: {     // 웹에 공개되는 값 (교적부와 같은 프로젝트). 보안 규칙은 파이어베이스 콘솔에서 관리합니다.
    apiKey: "AIzaSyBYm3i5AjPnpjUMOLByKuUCK_yHHCja0-8",
    authDomain: "pastoral-compass-plan.firebaseapp.com",
    projectId: "pastoral-compass-plan",
    storageBucket: "pastoral-compass-plan.firebasestorage.app",
    messagingSenderId: "842426448257",
    appId: "1:842426448257:web:f8ed6c0d926ef7770c5080"
  },
  // 앱 확인(App Check) reCAPTCHA Enterprise 사이트 키(공개용). 교적부 카드를 찾을 때만 씁니다. 비우면 붙이지 않습니다.
  APP_CHECK_KEY: "6LcfSEAuAAAAAFmP_VH-IMcJgpjLBDhgWrkX817-",
  GAS_URL: "https://script.google.com/macros/s/AKfycbzm9LqE1AGsBaopu6V5p6WCoZ71lAmhI1rv198XVHU11eBP-QzJxHPxM1C9L2hceGYsUA/exec",
  // 목장 관리 앱(목자 앱) 웹앱 주소: 우리 목장 출석 체크가 여기에 저장합니다. mokja/index.html 의 EXEC 와 같은 주소
  MOKJA_URL: "https://script.google.com/macros/s/AKfycbyFewlUoSqurkr1unjibwqYW4K096tpwUc8uaX1-Hf8g3phRCXhPDRHcjFMeDQW-WA2/exec",
  MOKJANGS: [
    "충성목장", "사랑목장", "소망목장", "감사목장", "은혜목장",
    "향기목장", "평안목장", "청년목장", "VIP목장",
    "교역자"
  ],
  LOCATIONS: {
    main_hall: "은혜홀",
    faith_hall: "믿음홀"
  }
};
