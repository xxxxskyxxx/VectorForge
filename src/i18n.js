/* VectorForge — Korean / English.
 * Made by joycg (joycg@naver.com) · https://cafe.naver.com/xxxsky · https://youtube.com/joycg
 * The interface is written in Korean. In English mode every Korean text that appears on the
 * page (markup, messages the code writes, messages from the local program or Higgsfield) is
 * looked up here as it appears and replaced; switching back restores the Korean originals.
 * Elements marked data-noi18n are left alone. */
(function (root) {
  'use strict';
  var EN = {
    /* ---- app: header, save menu, preview ---- */
    '이미지를 색상별 레이어의 패스로 바꿔 일러스트레이터 파일로 저장합니다': 'Turns an image into color-layered paths and saves it as an Illustrator file',
    '플러그인 설치': 'Install plugin', '저장': 'Save', '저장 형식': 'Save as', '색상마다 레이어가 나뉩니다': 'One layer per color',
    '레이어 포함': 'with layers', '웹 · 범용': 'web · general', '인쇄 · 구버전': 'print · legacy', '네 형식 모두': 'all four formats',
    'SVG 코드 복사': 'Copy SVG code', '일러스트레이터에 바로 붙여넣을 수 있습니다': 'Paste it straight into Illustrator',
    '이 화면에서는 .ai와 .eps를 직접 내려받을 수 없어 ZIP으로 감싸 저장합니다. 압축을 풀면 원래 파일이 나옵니다.': 'Here .ai and .eps files cannot be downloaded directly, so they are saved inside a ZIP. Unzip it to get the file.',
    '벡터': 'Vector', '아웃라인': 'Outline', '원본': 'Original', '샘플 이미지': 'Sample image', '크기': 'Size', '레이어': 'Layers',
    '패스': 'Paths', '앵커': 'Anchors', '처리': 'Time', '이미지': 'Image', '파일에서': 'From file', '힉스필드 생성': 'Higgsfield',
    '이미지 열기': 'Open image', '샘플': 'Sample', '이미지 · AI 열기': 'Open image / AI',
    'AI 파일(.ai)을 열면 모양은 그대로 두고 복잡하게 찍힌 점만 정리합니다. 면과 선 모두 직선은 직선으로, 원은 네 점으로, 모서리는 한 점으로 다시 놓습니다.': 'Open an AI file (.ai) to tidy its cluttered anchors while the shapes stay as they are. In fills and lines alike, straight lines stay straight, circles get four points, each corner gets one.',
    'AI 파일을 읽는 중…': 'Reading the AI file…', 'AI 파일을 읽지 못했습니다.': "Couldn't read the AI file.", '원본 파일': 'Original file',
    'AI 파일을 읽지 못했습니다. 일러스트레이터에서 [PDF 호환 파일 만들기]를 켜고 다시 저장해 보세요.': "Couldn't read the AI file. In Illustrator, save it again with \"Create PDF Compatible File\" turned on.",
    '이 파일에서 패스를 찾지 못했습니다. 글자는 윤곽선 만들기로 바꾼 뒤 다시 저장해 보세요.': 'No paths were found in this file. Turn the text into outlines (Create Outlines), then save it again.',
    'PNG · JPG · WebP · GIF. 미리보기에 끌어다 놓거나 붙여넣어도 됩니다. 이미지는 이 기기 안에서만 처리됩니다.': 'PNG · JPG · WebP · GIF. You can also drop or paste onto the preview. Images are processed on this device only.',
    /* ---- app: Higgsfield ---- */
    '힉스필드 로그인 확인': 'Check Higgsfield connection', '확인 전': 'Not checked', '로그아웃': 'Sign out',
    'Claude에 연결된 힉스필드 계정으로 이미지를 만듭니다. API 키는 필요 없고, 크레딧은 그 계정에서 차감됩니다.': 'Creates images with the Higgsfield account connected to Claude. No API key needed; credits come from that account.',
    '브라우저에 힉스필드 로그인 창을 열었습니다. 로그인하고 허용을 누르면 여기로 자동으로 이어집니다.': 'The Higgsfield sign-in page is open in your browser. Sign in and press Allow, and this continues on its own.',
    '로그인 창 다시 열기': 'Reopen sign-in page', '취소': 'Cancel',
    '창이 안 보이면 이 주소를 복사해 브라우저 주소창에 붙여넣으세요': "If you don't see it, copy this address into your browser's address bar",
    '프롬프트': 'Prompt', '벡터화에 유리한 스타일 문구 덧붙이기 (플랫 컬러, 선명한 경계, 그러데이션 없음)': 'Add vector-friendly style words (flat colors, crisp edges, no gradients)',
    '모델': 'Model', '비율': 'Aspect', '해상도': 'Resolution', '품질': 'Quality', '낮음': 'Low', '보통': 'Medium', '높음': 'High',
    '레퍼런스 고르기': 'Pick references', '내 힉스필드 이미지에서 최대 4장': 'Up to 4 from your Higgsfield images',
    '레퍼런스 파일 추가': 'Add reference files', '생성 후 벡터 변환': 'Generate & vectorize', '예상 크레딧': 'Estimate credits',
    'GPT Image 2.6 · 기본': 'GPT Image 2.6 · default', 'Nano Banana 2.1 · 일러스트·캐릭터': 'Nano Banana 2.1 · illustration · characters',
    'Nano Banana Pro · 고품질': 'Nano Banana Pro · high quality', 'Recraft V4.1 · 로고·아이콘 (레퍼런스 없음)': 'Recraft V4.1 · logos · icons (no references)',
    '모델 ID 직접 입력': 'Enter a model ID',
    '힉스필드 로그인이 필요합니다. 위의 [힉스필드 로그인]을 누르세요.': 'Higgsfield sign-in needed. Press [Sign in to Higgsfield] above.',
    '힉스필드 로그인이 만료됐습니다. claude.ai 설정 → 커넥터에서 higgsfield를 다시 연결하세요.': 'The Higgsfield sign-in expired. Reconnect higgsfield in claude.ai Settings → Connectors.',
    '이 계정에 higgsfield 커넥터가 없습니다. claude.ai 설정 → 커넥터에서 추가하세요.': 'This account has no higgsfield connector. Add it in claude.ai Settings → Connectors.',
    'higgsfield 커넥터가 여러 개입니다. 뜨는 선택 창에서 하나를 고른 뒤 다시 누르세요.': 'There are several higgsfield connectors. Pick one in the dialog, then press again.',
    '이 페이지의 힉스필드 사용을 허용하지 않았습니다. 다시 눌러 허용하면 진행됩니다.': "This page wasn't allowed to use Higgsfield. Press again and allow it to continue.",
    '조직 정책으로 이 힉스필드 기능이 막혀 있습니다.': "Your organization's policy blocks this Higgsfield feature.",
    '힉스필드 크레딧이 부족합니다. higgsfield.ai에서 크레딧을 충전한 뒤 다시 누르세요.': 'Not enough Higgsfield credits. Top up on higgsfield.ai, then press again.',
    '힉스필드가 응답하지 않았습니다. 잠시 뒤 다시 누르세요.': "Higgsfield didn't respond. Try again in a moment.",
    '이 화면에서는 힉스필드 연결을 쓸 수 없습니다.': "Higgsfield isn't available here.",
    '응답이 끊겨 생성 여부를 알 수 없습니다. 힉스필드 생성 기록을 확인한 뒤 다시 누르세요.': "The connection dropped, so it's unknown whether the image was made. Check your Higgsfield history before trying again.",
    '결과 주소 형식을 알 수 없습니다.': 'Unrecognized result address.', '받은 이미지를 열 수 없습니다.': "Couldn't open the received image.",
    '프롬프트를 입력하세요.': 'Enter a prompt.', '모델 ID를 입력하세요. 예: soul_2': 'Enter a model ID, e.g. soul_2',
    '10분 안에 끝나지 않았습니다. 힉스필드 생성 기록에서 결과를 확인하세요.': "Didn't finish within 10 minutes. Check your Higgsfield history for the result.",
    '이 모델은 레퍼런스 이미지를 받지 않습니다. 다른 모델을 고르거나 레퍼런스를 빼세요.': "This model doesn't take reference images. Pick another model or remove the references.",
    '생성 요청을 보내는 중…': 'Sending the request…', '생성 중…': 'Generating…', '결과 이미지를 가져오는 중…': 'Fetching the result…',
    '힉스필드 생성 이미지': 'Higgsfield image',
    '생성 완료. 벡터로 바꿨습니다. 위쪽 [저장]을 눌러 .ai 등으로 저장하세요.': 'Done and vectorized. Press [Save] at the top to save it as .ai and more.',
    '예상 크레딧 확인 중…': 'Estimating credits…', '확인 중…': 'Checking…', '연결됨': 'Connected', '크레딧 새로 고침': 'Refresh credits',
    '연결 안 됨': 'Not connected', '힉스필드 이미지 목록을 불러오는 중…': 'Loading your Higgsfield images…',
    '힉스필드에 올리거나 생성한 이미지가 아직 없습니다.': 'No uploaded or generated Higgsfield images yet.', '미리보기를 만드는 중…': 'Making previews…',
    '레퍼런스로 쓸 이미지를 누르세요. 새 파일은 힉스필드에 먼저 올리면 여기에 나타납니다.': 'Click the images to use as references. Upload new files to Higgsfield first and they appear here.',
    '로그인이 만료됐습니다. [힉스필드 로그인]을 다시 누르세요.': 'The sign-in expired. Press [Sign in to Higgsfield] again.',
    'VectorForge 내부 서버에 연결하지 못했습니다': "Couldn't reach VectorForge's local server",
    '힉스필드 계정으로 로그인돼 있습니다. 생성 크레딧은 이 계정에서 차감됩니다.': 'Signed in with your Higgsfield account. Generation credits come from this account.',
    '힉스필드 로그인': 'Sign in to Higgsfield', '로그인 안 됨': 'Not signed in', '로그인 전': 'Signed out',
    '힉스필드 계정으로 로그인합니다. 버튼을 누르면 브라우저에 힉스필드 로그인 창이 열리고, higgsfield.ai에 이미 로그인돼 있으면 허용만 누르면 됩니다. API 키는 필요 없습니다.': "Sign in with your Higgsfield account. The button opens Higgsfield's sign-in page in your browser; if you're already signed in on higgsfield.ai, just press Allow. No API key needed.",
    '힉스필드에 로그인했습니다.': 'Signed in to Higgsfield.', '로그인 시간이 지났습니다. 다시 누르세요.': 'The sign-in timed out. Press again.',
    '로그인 창 여는 중…': 'Opening the sign-in page…', '로그인을 시작하지 못했습니다': "Couldn't start the sign-in",
    '브라우저에서 로그인 기다리는 중…': 'Waiting for sign-in in the browser…', '이 모델은 레퍼런스를 받지 않습니다': "This model doesn't take references",
    '힉스필드에서 로그아웃했습니다.': 'Signed out of Higgsfield.',
    '플러그인을 설치했습니다. 일러스트레이터를 다시 시작하고 창 > 확장 > VectorForge를 여세요.': 'Plugin installed. Restart Illustrator and open Window > Extensions > VectorForge.',
    '플러그인을 설치하지 못했습니다. VectorForge를 다시 실행해 보세요.': "Couldn't install the plugin. Try restarting VectorForge.",
    '알 수 없는 오류': 'unknown error',
    /* ---- app: tracing ---- */
    '추적 설정': 'Tracing', '프리셋': 'Preset', '로고·아이콘': 'Logo · icon', '일러스트': 'Illustration', '사진': 'Photo', '도형 유지': 'Keep shapes',
    '— 직선은 직선으로, 원은 네 점으로, 모서리와 직선·곡선이 만나는 곳은 한 점으로 만듭니다. 곡선에는 위·아래·왼쪽·오른쪽 꼭짓점에만 점을 둡니다(원 4점, 반원 1점).': '— straight lines stay straight, circles get four points, and corners and line-curve joins get one point. Curves keep points only at their top, bottom, left and right extremes (4 on a circle, 1 on a half circle).',
    '색상 수 (레이어 수)': 'Colors (layers)', '곡선 단순화': 'Curve smoothing', '낮을수록 원본에 가깝고 앵커가 많아집니다': 'Lower follows the original more closely, with more anchors',
    '모서리 판정 각도': 'Corner angle', '이보다 급하게 꺾이면 모서리 점으로 둡니다': 'Turns sharper than this become corner points',
    '잡티 제거': 'Speckle removal', '이 면적보다 작은 조각은 주변 색에 합칩니다. 작은 형태가 사라지면 낮추세요': 'Pieces smaller than this merge into their surroundings. Lower it if small shapes disappear',
    '점 보기': 'Show anchors', '맞춤': 'Fit', '축소': 'Zoom out', '확대': 'Zoom in', '휠로 확대·축소, 드래그로 이동, 더블클릭으로 맞춤': 'Wheel to zoom, drag to move, double-click to fit',
    '잔굴곡 펴기': 'Smooth small bumps', 'AI 파일 전용. 이 크기보다 작은 요철을 매끈한 곡선으로 폅니다. 모양이 달라지면 낮추세요': 'AI files only. Unevenness smaller than this is ironed into a smooth curve. Lower it if the shape changes', '끔': 'Off',
    '노이즈 완화': 'Noise smoothing', '그러데이션·JPG 얼룩이 지저분하게 잡힐 때 올립니다': 'Raise it when gradients or JPEG artifacts trace messily',
    '처리 해상도': 'Working size', '512px (빠름)': '512px (fast)', '2048px (정밀)': '2048px (precise)',
    '겹쳐 쌓기': 'Stacked', '아래 레이어가 위 레이어 밑까지 이어져 틈이 없습니다': 'Lower layers run under upper ones, so there are no gaps',
    '맞대어 자르기': 'Cut out', '색 영역이 서로 겹치지 않는 조각이 됩니다': 'Color areas become pieces that never overlap',
    '눈 아이콘을 끄면 미리보기와 내보내기에서 빠집니다. 목록 위쪽이 맨 아래 레이어입니다.': 'Turn off the eye to leave a layer out of the preview and the export. The top of the list is the bottom layer.',
    /* ---- app: attributes and other messages ---- */
    '일러스트레이터에 VectorForge 패널을 설치합니다': 'Installs the VectorForge panel in Illustrator', '저장 형식 고르기 (Ctrl+S)': 'Choose a format to save (Ctrl+S)',
    'SVG 코드': 'SVG code', '밝은 화면 / 어두운 화면 전환': 'Switch light / dark', '미리보기 방식': 'Preview mode', '이미지 가져오는 방법': 'Image source',
    '예: 노을 지는 바닷가 절벽 위의 등대, 갈매기 세 마리': 'e.g. a lighthouse on a seaside cliff at sunset, three seagulls',
    '힉스필드 모델 ID (예: soul_2)': 'Higgsfield model ID (e.g. soul_2)', '레이어 겹침 방식': 'Layer overlap', '언어': 'Language',
    '이미지 파일만 불러올 수 있습니다. PNG나 JPG를 선택하세요.': 'Only image files can be opened. Choose a PNG or JPG.',
    '이미지나 AI 파일만 불러올 수 있습니다. PNG, JPG, AI 파일을 선택하세요.': 'Only images and AI files can be opened. Choose a PNG, JPG or AI file.', '붙여넣은 이미지': 'Pasted image',
    '이 파일은 열 수 없습니다. 다른 형식으로 저장해 다시 시도하세요.': "This file can't be opened. Save it in another format and try again.",
    '이미지를 읽지 못했습니다.': "Couldn't read the image.", '원본 이미지': 'Original image', '벡터 변환 결과': 'Vectorized result',
    '이 화면에서는 파일 저장을 쓸 수 없습니다. SVG 코드 복사를 이용하세요.': "Saving files isn't available here. Use Copy SVG code.",
    '저장 확인 창을 기다리는 중…': 'Waiting for the save confirmation…', '저장을 취소했습니다.': 'Save canceled.',
    '이미 열린 저장 확인 창이 있습니다. 닫은 뒤 다시 누르세요.': 'A save confirmation is already open. Close it and try again.',
    'Adobe Illustrator 파일': 'Adobe Illustrator file', 'EPS 파일': 'EPS file', 'SVG 파일': 'SVG file', 'PDF 파일': 'PDF file', 'ZIP 압축 파일': 'ZIP archive',
    '아래 상자의 코드를 전체 선택해 복사하세요.': 'Select all the code in the box below and copy it.',
    /* ---- messages from VectorForge.exe ---- */
    '힉스필드 로그인 서버 주소가 올바르지 않습니다': "Higgsfield's sign-in server address is invalid",
    '힉스필드 로그인 서버가 프로그램 등록을 받지 않습니다': "Higgsfield's sign-in server doesn't accept app registration",
    '힉스필드 로그인 서버가 프로그램 등록을 받지 않습니다.': "Higgsfield's sign-in server doesn't accept app registration.",
    '힉스필드 로그인 서버 주소가 올바르지 않습니다.': "Higgsfield's sign-in server address is invalid.",
    '힉스필드 등록 응답을 읽지 못했습니다': "Couldn't read Higgsfield's registration answer",
    '로그인이 만료됐습니다.': 'The sign-in expired.', '로그인을 취소했습니다.': 'Sign-in canceled.', '로그인 응답에 코드가 없습니다.': 'The sign-in answer had no code.',
    '이 힉스필드 계정으로는 이 기능을 쓸 수 없습니다 (구독이 필요할 수 있습니다).': "This Higgsfield account can't use this feature (a subscription may be needed).",
    '힉스필드 응답이 중간에 끊겼습니다': "Higgsfield's answer was cut off", '힉스필드 응답을 읽지 못했습니다': "Couldn't read Higgsfield's answer",
    '힉스필드 응답을 읽지 못했습니다.': "Couldn't read Higgsfield's answer.", '힉스필드 세션을 열지 못했습니다.': "Couldn't open a Higgsfield session.",
    '힉스필드 로그인이 필요합니다': 'Higgsfield sign-in needed', '힉스필드 로그인이 필요합니다.': 'Higgsfield sign-in needed.', '허용되지 않은 요청입니다': 'Request not allowed',
    'APPDATA 폴더를 찾지 못했습니다': "Couldn't find the APPDATA folder",
    '플러그인 설치는 Windows용 VectorForge.exe에서만 됩니다': 'The plugin can only be installed from VectorForge.exe on Windows',
    '힉스필드에 연결하지 못했습니다': "Couldn't connect to Higgsfield",
    /* ---- Illustrator panel ---- */
    '이미지 생성': 'Generate', '벡터 변환': 'Vectorize', '힉스필드 계정': 'Higgsfield account',
    '힉스필드 계정으로 로그인합니다. 버튼을 누르면 브라우저에 힉스필드 로그인 창이 열리고, higgsfield.ai에 이미 로그인돼 있으면 허용만 누르면 됩니다. API 키는 필요 없고, 크레딧은 그 계정에서 차감됩니다.': "Sign in with your Higgsfield account. The button opens Higgsfield's sign-in page in your browser; if you're already signed in on higgsfield.ai, just press Allow. No API key needed; credits come from that account.",
    '브라우저에서 로그인하고 허용을 누르면 여기로 자동으로 이어집니다.': 'Sign in in the browser and press Allow, and this continues on its own.',
    '창이 안 보이면 이 주소를 복사해 브라우저에 붙여넣으세요': "If you don't see it, copy this address into your browser",
    'GPT Image 2.6 — 기본, 레퍼런스 최대 10장': 'GPT Image 2.6 — default, up to 10 references', 'Nano Banana 2.1 — 일러스트·캐릭터': 'Nano Banana 2.1 — illustration · characters',
    'Nano Banana Pro — 고품질': 'Nano Banana Pro — high quality', 'Recraft V4.1 — 로고·아이콘 (레퍼런스 없음)': 'Recraft V4.1 — logos · icons (no references)',
    '직접 입력 (힉스필드 모델 ID)': 'Enter a Higgsfield model ID', '예: soul_2': 'e.g. soul_2', '추가 파라미터 (JSON)': 'Extra parameters (JSON)',
    '모델별 파라미터를 JSON으로 적으면 요청에 합쳐집니다. 모델에 없는 파라미터는 힉스필드가 거절합니다.': "Model parameters written as JSON are merged into the request. Higgsfield refuses parameters the model doesn't have.",
    '레퍼런스 이미지': 'Reference images', '파일 추가': 'Add files', '아트보드 캡처': 'Capture artboard', '생성': 'Generate',
    '생성 결과': 'Results', '누르면 벡터 변환 탭으로 넘어갑니다': 'click one to vectorize it', '아직 생성한 이미지가 없습니다.': 'No generated images yet.',
    '이미지 없음': 'No image', '생성 결과를 고르거나 이미지 파일을 여세요.': 'Pick a result or open an image file.',
    '겹침 방식': 'Overlap', '겹쳐 쌓기 (틈 없음)': 'Stacked (no gaps)', '도형 유지 (직선·원·모서리 점을 정확하게)': 'Keep shapes (exact lines, circles and corner points)',
    '아웃라인으로 미리보기': 'Preview as outlines', '배치 위치': 'Place into', '현재 문서의 활성 아트보드 가운데': 'Center of the active artboard',
    '새 문서로 열기': 'A new document', '레이어로 나눠 일러스트에 배치': 'Place in Illustrator as layers', '문서 저장': 'Save document',
    '미리보기 모드': 'Preview mode', '일러스트레이터 안에서 패널을 열어야 합니다.': 'Open the panel inside Illustrator.',
    '열려 있는 문서가 없습니다. 문서를 열고 다시 누르세요.': 'No document is open. Open one and press again.',
    '임시 파일을 만들지 못했습니다. 디스크 공간과 임시 폴더 권한을 확인하세요.': "Couldn't create a temporary file. Check disk space and temp folder permissions.",
    '가져온 SVG에서 색상 그룹을 찾지 못했습니다. 배치 위치를 "새 문서로 열기"로 바꿔 다시 시도하세요.': 'No color groups were found in the imported SVG. Switch "Place into" to "A new document" and try again.',
    '이 환경에서는 아트보드 캡처를 쓸 수 없습니다 (Node 비활성).': "Artboard capture isn't available here (Node disabled).",
    '현재 아트보드를 레퍼런스로 넣었습니다.': 'Added the current artboard as a reference.',
    '이 환경에서는 힉스필드에 로그인할 수 없습니다 (Node 비활성).': "Higgsfield sign-in isn't available here (Node disabled).",
    '로그인 중…': 'Signing in…', '연결 실패': 'Connection failed', '로그인 필요': 'Sign-in needed',
    '로그인이 만료됐습니다. 다시 로그인하세요.': 'The sign-in expired. Sign in again.',
    '먼저 힉스필드에 로그인하세요.': 'Sign in to Higgsfield first.', '힉스필드 모델 ID를 입력하세요. 예: soul_2': 'Enter a Higgsfield model ID, e.g. soul_2',
    '생성 요청을 보냈습니다…': 'Request sent…', '이미지 내려받는 중…': 'Downloading the image…', '생성 완료. 결과를 눌러 벡터로 바꾸세요.': 'Done. Click the result to vectorize it.',
    '15분 안에 끝나지 않았습니다. 힉스필드 생성 기록에서 결과를 확인하세요.': "Didn't finish within 15 minutes. Check your Higgsfield history for the result.",
    '이미지를 열 수 없습니다.': "Couldn't open the image.", '패스 추적 중…': 'Tracing paths…',
    '먼저 이미지를 불러와 벡터로 바꾸세요.': 'Open an image and vectorize it first.',
    '이 환경에서는 파일을 쓸 수 없어 배치할 수 없습니다 (Node 비활성).': "Files can't be written here, so placing isn't possible (Node disabled).",
    '일러스트레이터에 배치하는 중…': 'Placing in Illustrator…', '레퍼런스는 10장까지 넣을 수 있습니다.': 'You can add up to 10 references.',
    '힉스필드 업로드 주소를 받지 못했습니다.': "Didn't get an upload address from Higgsfield.", '업로드 주소가 올바르지 않습니다.': 'The upload address is invalid.',
    '결과 주소가 올바르지 않습니다.': 'The result address is invalid.', '로그인 응답을 받을 포트를 열지 못했습니다': "Couldn't open a port for the sign-in answer"
  };
  /* messages with a changing part: [pattern on the Korean text, English (or a function)] */
  var RX = [
    [/^변환 중 오류가 났습니다: ([\s\S]*)$/, 'Conversion failed: $1'],
    [/^점 ([\d,]+)개를 ([\d,]+)개로 정리했습니다\. 그러데이션·글자·사진은 불러오지 않았습니다\.$/, 'Tidied $1 anchors down to $2. Gradients, text and photos were not brought in.'],
    [/^점 ([\d,]+)개를 ([\d,]+)개로 정리했습니다\.$/, 'Tidied $1 anchors down to $2.'],
    [/^(.+) 저장됨$/, '$1 saved'],
    [/^저장됨: ([\s\S]*)$/, 'Saved: $1'],
    [/^저장하지 못했습니다 \((.*)\)\. SVG 코드 복사를 이용하세요\.$/, function (m) { return "Couldn't save (" + tr(m[1]) + '). Use Copy SVG code.'; }],
    [/^저장하지 못했습니다: ([\s\S]*)$/, "Couldn't save: $1"],
    [/^(.+) 내려받기를 시작했습니다$/, 'Started downloading $1'],
    [/^SVG 코드를 복사했습니다 \((\d+)KB\)$/, 'Copied the SVG code ($1 KB)'],
    [/^힉스필드에 연결하지 못했습니다\. 인터넷 연결을 확인하고 다시 누르세요\. \(([\s\S]*)\)$/, function (m) { return "Couldn't connect to Higgsfield. Check your internet connection and try again. (" + tr(m[1]) + ')'; }],
    [/^힉스필드에 연결하지 못했습니다\. 인터넷 연결을 확인하세요\. \(([\s\S]*)\)$/, function (m) { return "Couldn't connect to Higgsfield. Check your internet connection. (" + tr(m[1]) + ')'; }],
    [/^힉스필드에 연결하지 못했습니다: ([\s\S]*)$/, "Couldn't connect to Higgsfield: $1"],
    [/^힉스필드가 요청을 거절했습니다: ([\s\S]*)$/, function (m) { return 'Higgsfield refused the request: ' + tr(m[1]); }],
    [/^힉스필드가 프로그램 등록을 거절했습니다 \(HTTP (\d+)\): ([\s\S]*)$/, 'Higgsfield refused to register the app (HTTP $1): $2'],
    [/^이미지를 가져오지 못했습니다\. ([\s\S]*)$/, "Couldn't fetch the image. $1"],
    [/^생성에 실패했습니다 \((.+)\)\. 프롬프트나 레퍼런스를 바꿔 다시 시도하세요\.$/, 'Generation failed ($1). Change the prompt or references and try again.'],
    [/^생성 중… (\d+)초 경과$/, 'Generating… $1 s'],
    [/^생성 중 · (\d+)초$/, 'Generating · $1 s'],
    [/^힉스필드 응답에서 작업 번호를 찾지 못했습니다: ([\s\S]*)$/, "Couldn't find a job ID in Higgsfield's answer: $1"],
    [/^예상 ([\d.,]+) 크레딧 \(생성은 하지 않았습니다\)( · 레퍼런스 제외 기준)?$/, function (m) { return 'About ' + m[1] + ' credits (nothing generated)' + (m[2] ? ' · without references' : ''); }],
    [/^예상 ([\d.,]+) 크레딧 \(생성은 하지 않았습니다(, 레퍼런스 제외 기준)?\)$/, function (m) { return 'About ' + m[1] + ' credits (nothing generated' + (m[2] ? ', without references)' : ')'); }],
    [/^연결됨 · ([\s\S]+)$/, function (m) { return 'Connected · ' + m[1].replace(/ 크레딧/g, ' credits'); }],
    [/^([\d.,]+) 크레딧$/, '$1 credits'],
    [/^레퍼런스 (\d+) \/ (\d+)장 선택$/, '$1 / $2 references picked'],
    [/^레퍼런스는 (\d+)장까지 고를 수 있습니다\.$/, 'You can pick up to $1 references.'],
    [/^레퍼런스는 (\d+)장까지 넣을 수 있습니다\.$/, 'You can add up to $1 references.'],
    [/^로그인하지 못했습니다: ([\s\S]*)$/, function (m) { return 'Sign-in failed: ' + tr(m[1]); }],
    [/^힉스필드 업로드 주소를 받지 못했습니다: ([\s\S]*)$/, "Didn't get an upload address from Higgsfield: $1"],
    [/^레퍼런스 올리는 중 (\d+)\/(\d+)…$/, 'Uploading reference $1/$2…'],
    [/^레퍼런스 (\d+)을\(를\) 올리지 못했습니다 \(HTTP (\d+)\)$/, "Couldn't upload reference $1 (HTTP $2)"],
    [/^레퍼런스를 올리지 못했습니다 \(HTTP (\d+)\)$/, "Couldn't upload the reference (HTTP $1)"],
    [/^결과 이미지를 내려받지 못했습니다 \(HTTP (\d+)\)$/, "Couldn't download the result (HTTP $1)"],
    [/^(.+) 빼기$/, 'Remove $1'],
    [/^레퍼런스 (\d+) \/ (\d+)장$/, '$1 / $2 references'],
    [/^PNG · JPG · WebP, 최대 (\d+)장$/, 'PNG · JPG · WebP, up to $1'],
    [/^(.+): PNG · JPG · WebP만 넣을 수 있습니다\.$/, '$1: only PNG, JPG and WebP can be added.'],
    [/^플러그인을 설치하지 못했습니다: ([\s\S]*)$/, function (m) { return "Couldn't install the plugin: " + tr(m[1]); }],
    [/^이전 패널을 지우지 못했습니다 \(일러스트레이터를 닫고 다시 시도하세요\): ([\s\S]*)$/, "Couldn't remove the old panel (close Illustrator and try again): $1"],
    [/^패널 파일을 쓰지 못했습니다: ([\s\S]*)$/, "Couldn't write the panel files: $1"],
    [/^패널은 복사했지만 PlayerDebugMode 설정에 실패했습니다: ([\s\S]*)$/, 'The panel was copied, but setting PlayerDebugMode failed: $1'],
    [/^토큰을 받지 못했습니다: ([\s\S]*)$/, "Didn't get a token: $1"],
    [/^로그인 응답을 받을 포트를 열지 못했습니다: ([\s\S]*)$/, "Couldn't open a port for the sign-in answer: $1"],
    [/^(.+) 다시 불러오기$/, 'Reload $1'],
    [/^(.+) 표시$/, 'Show $1'],
    [/^([\d,]+)점$/, '$1 pts'],
    [/^(\d+)개$/, '$1'],
    [/^(\d+)색$/, '$1 colors'],
    [/^레퍼런스 (\d+)$/, 'Reference $1'],
    [/^(\d+) \/ 10$/, '$1 / 10'],
    [/^추적 완료 · (\d+)ms$/, 'Traced · $1 ms'],
    [/^레이어 (\d+)개로 배치했습니다\. 레이어 패널에서 "(.+)" 아래를 확인하세요\.$/, 'Placed as $1 layers. Look under "$2" in the Layers panel.'],
    [/^일러스트레이터 오류: ([\s\S]*)$/, 'Illustrator error: $1'],
    [/^캡처한 파일을 읽지 못했습니다: ([\s\S]*)$/, "Couldn't read the captured file: $1"],
    [/^임시 파일을 쓰지 못했습니다: ([\s\S]*)$/, "Couldn't write a temporary file: $1"],
    [/^추가 파라미터가 올바른 JSON이 아닙니다: ([\s\S]*)$/, 'Extra parameters are not valid JSON: $1'],
    [/^(.+) · (\d+)×(\d+)$/, '$1 · $2×$3']
  ];
  var HANGUL = /[ㄱ-ㆎ가-힣]/;
  var lang = 'ko';
  function tr(s) {
    if (lang !== 'en' || typeof s !== 'string' || !HANGUL.test(s)) return s;
    var m = /^(\s*)([\s\S]*?)(\s*)$/.exec(s), core = m[2];
    if (Object.prototype.hasOwnProperty.call(EN, core)) return m[1] + EN[core] + m[3];
    for (var i = 0; i < RX.length; i++) {
      var r = RX[i], x = r[0].exec(core);
      if (x) return m[1] + (typeof r[1] === 'function' ? r[1](x) : core.replace(r[0], r[1])) + m[3];
    }
    return s;
  }
  /* ---------- the page ---------- */
  var texts = new WeakMap(), attrs = new WeakMap(), ATTRS = ['placeholder', 'aria-label', 'title', 'alt'];
  var SKIP = { SCRIPT: 1, STYLE: 1, TEXTAREA: 1 };
  function textNode(n) {
    var p = n.parentNode; if (!p || SKIP[p.nodeName]) return;
    var cur = n.nodeValue, r = texts.get(n), src = r && cur === r.out ? r.src : cur;
    if (lang === 'en') {
      if (!HANGUL.test(src)) { texts.delete(n); return; }
      var out = tr(src); texts.set(n, { src: src, out: out });
      if (out !== cur) n.nodeValue = out;
    } else if (r) { texts.delete(n); if (cur === r.out && cur !== r.src) n.nodeValue = r.src; }
  }
  function attr(el, a) {
    if (!el.hasAttribute(a)) return;
    var cur = el.getAttribute(a), all = attrs.get(el) || {}, r = all[a], src = r && cur === r.out ? r.src : cur;
    if (lang === 'en') {
      if (!HANGUL.test(src)) { delete all[a]; return; }
      var out = tr(src); all[a] = { src: src, out: out }; attrs.set(el, all);
      if (out !== cur) el.setAttribute(a, out);
    } else if (r) { delete all[a]; if (cur === r.out && cur !== r.src) el.setAttribute(a, r.src); }
  }
  function visit(n) {
    if (n.nodeType === 3) return textNode(n);
    if (n.nodeType !== 1 || (n.hasAttribute && n.hasAttribute('data-noi18n'))) return;
    for (var i = 0; i < ATTRS.length; i++) attr(n, ATTRS[i]);
    if (SKIP[n.nodeName] || n.namespaceURI === 'http://www.w3.org/2000/svg') return; // icons and drawings hold no text
    for (var c = n.firstChild; c; c = c.nextSibling) visit(c);
  }
  var obs = null;
  function watch() {
    if (obs || typeof MutationObserver === 'undefined') return;
    obs = new MutationObserver(function (muts) {
      if (lang !== 'en') return;
      muts.forEach(function (m) {
        if (m.type === 'childList') Array.prototype.forEach.call(m.addedNodes, visit);
        else if (m.type === 'characterData') textNode(m.target);
        else if (m.type === 'attributes') { var el = m.target; if (!el.closest || !el.closest('[data-noi18n]')) attr(el, m.attributeName); }
      });
    });
    obs.observe(document.body, { childList: true, subtree: true, characterData: true, attributes: true, attributeFilter: ATTRS });
  }
  var listeners = [];
  function setLang(l, save) {
    lang = l === 'en' ? 'en' : 'ko';
    document.documentElement.lang = lang;
    visit(document.body); watch();
    Array.prototype.forEach.call(document.querySelectorAll('[data-lang]'), function (b) { b.setAttribute('aria-pressed', String(b.getAttribute('data-lang') === lang)); });
    if (save !== false) { try { localStorage.setItem('vf.lang', lang); } catch (e) {} }
    listeners.forEach(function (f) { try { f(lang); } catch (e) {} });
  }
  function start() {
    var l = null;
    try { l = localStorage.getItem('vf.lang'); } catch (e) {}
    if (l !== 'ko' && l !== 'en') l = 'ko';                     // Korean first; English is one press away and is remembered
    Array.prototype.forEach.call(document.querySelectorAll('[data-lang]'), function (b) {
      b.addEventListener('click', function () { setLang(b.getAttribute('data-lang')); });
    });
    setLang(l, false);
  }
  root.VFI18N = { tr: tr, setLang: setLang, start: start, onChange: function (f) { listeners.push(f); }, get lang() { return lang; } };
})(typeof window !== 'undefined' ? window : this);
