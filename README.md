# Flowcut Studio 3.3.2

[PC에서 편집기 열기](https://kaia-token-creator.github.io/flowcut-studio/)

한국어와 영어 영상에서 어절을 찾아 비트 위에 직접 배치하는 브라우저 편집기입니다. 최신 데스크톱 Chrome 또는 Edge를 권장합니다. GitHub Pages에서 정적 파일만 제공합니다. 영상, 음성, 자막, 글꼴을 외부로 전송하지 않습니다.

1. 재생 가능한 5분 이내 영상 파일과 언어를 고르고 **수동편집** 또는 **자동생성**을 누르세요. 처음 분석할 때 Hugging Face에서 인식 모델, jsDelivr에서 ONNX 실행 파일을 받습니다. 브라우저 캐시 상태에 따라 다시 받을 수 있습니다. 모델이 필요 없으면 **직접 구간 지정**을 고르세요.
2. 자동생성은 선택한 반주에 맞춰 어절을 시간순으로 배치합니다. 16분음표 주변의 반주 강세와 발음 강세를 맞추고 음높이를 유지하며 어절 안의 모음 강세까지 조절합니다. 어절 전체의 속도는 최대 1.42배이고, 짧은 구간별 속도는 달라질 수 있습니다. 문장 사이에는 선택적으로 쉼을 넣습니다. 반주 변경 후 자동생성을 다시 누르면 현재 보관함 순서를 기준으로 재배치합니다. 원본 어절별 자막과 스타일은 유지하며 수동 복제와 개별 위치는 초기화합니다. Ctrl+Z로 되돌릴 수 있습니다. 최대 600어절, 결과 5분까지 지원합니다.

   기본 정밀 인식은 Whisper Small을 사용합니다. 메모리나 다운로드가 부담되면 발음 정렬 또는 가볍게 모드를 선택하세요. 자막 일괄 교정으로 반복되는 오타를 바꿀 수 있습니다. 새 모델로 다시 분석하려면 수동편집을 누르세요. 다시 분석하면 교정 내용은 초기화됩니다.

   어절을 듣고 보관함에서 더블클릭 또는 우클릭으로 인식 문구와 구간을 고치세요. 배경음, 잡음, 빠른 발화에 따라 인식이 부정확할 수 있습니다.
3. 반주와 박자를 고르고 타임라인에 어절을 드래그하세요. 겹치는 동안에는 늦게 시작하는 클립의 영상, 음성, 자막이 우선합니다. 시작점이 같으면 나중에 추가한 클립이 우선합니다. Shift+클릭으로 가려진 클립을 선택하세요. Alt를 누른 채 드래그하면 눈금을 무시하고 Alt+좌우 방향키로 5ms씩 이동할 수 있습니다. 선택한 클립은 Ctrl+C로 복사하고 재생 커서 위치에 Ctrl+V로 붙여넣습니다. Mac에서는 Command를 사용하세요. 붙여넣을 때마다 커서가 새 클립 끝으로 이동합니다. 보관함의 ＋를 누르면 현재 위치에 넣고 끝으로 이동합니다. 빈 구간은 첫 장면 또는 직전 클립 끝 장면으로 채워집니다. 클립을 선택하고 화면에서 자막을 끌어 위치를 조절하세요.
4. 스페이스바로 미리 보고 **여기서 컷**으로 끝을 정하세요. **MP4 내보내기** 완료 후 **MP4 저장**을 누르세요. 절전은 긴 변 1280px 24fps, 고화질은 1920px 30fps까지 지원합니다. H.264가 없으면 지원 장치에서 VP9으로 저장합니다. 재생 호환성은 장치에 따라 다릅니다.
5. 이 탭의 세션 저장소에 편집 정보를 임시 저장합니다. 새로고침했다면 같은 파일을 선택하세요. 직접 추가한 글꼴은 다시 불러와야 합니다. 작업을 마치기 전에 탭을 닫지 마세요.

분석과 렌더링은 별도 워커에서 하나씩 실행합니다. 저장을 지원하는 브라우저에서는 출력 중 로컬 임시 파일을 사용하고, 다른 환경에서는 메모리를 사용합니다. 네트워크 연결이나 코덱 문제로 음성 분석이 실패하면 직접 구간을 입력할 수 있습니다. GitHub Codespaces, Python, 별도 API 키가 필요 없습니다.

## 라이브러리

- [Mediabunny 1.66.8](https://www.npmjs.com/package/mediabunny/v/1.66.8) 및 [AAC encoder 1.66.8](https://www.npmjs.com/package/@mediabunny/aac-encoder/v/1.66.8), [MPL 2.0](licenses/mediabunny.txt). AAC 모듈의 mediabunny import를 로컬 경로로 변경했습니다. [소스와 빌드 안내](https://github.com/Vanilagy/mediabunny/tree/v1.66.8), [FFmpeg 빌드 정보](licenses/aac.md), [LGPL](licenses/ffmpeg/COPYING.LGPLv2.1).
- [Transformers.js 3.8.1](https://www.npmjs.com/package/@huggingface/transformers/v/3.8.1), [Apache 2.0](licenses/transformers.txt). [Whisper small](https://huggingface.co/Xenova/whisper-small), [Whisper tiny](https://huggingface.co/Xenova/whisper-tiny), [Whisper base](https://huggingface.co/Xenova/whisper-base).
