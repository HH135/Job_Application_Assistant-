# Career Tracker

개인 채용 지원을 등록하고 수정하는 한국어 웹앱입니다. 실제 모드에서는 Supabase Auth로 로그인하고 Supabase PostgreSQL에 기록을 저장합니다. 같은 계정으로 PC와 휴대폰에서 접속하면 같은 기록을 볼 수 있습니다. 지원 상세에서 전형일·단계·결과·메모를 추가하고 수정할 수 있습니다. 전형일을 비워 두면 날짜가 있는 이력 아래에 표시됩니다. 지원 상태와 전형 이력은 각각 저장합니다. 기업별 관리, 면접, 오퍼, 분석, 시트 가져오기와 백업은 후속 범위입니다.

## 로컬 실행

Node.js 22.12 이상과 npm을 사용합니다. 아래 명령은 저장소의 `career-tracker/`에서 실행합니다.

```sh
npm ci
cp .env.example .env.local
npm run dev
npm run check
npm run build
npm run preview
```

`.env.local`에는 프로젝트 URL과 **Publishable key**를 입력합니다. 기존 프로젝트의 공개 `anon` 키도 사용할 수 있습니다. URL과 키가 비어 있으면 앱에 연결 설정 안내가 표시됩니다. 관리자 키(`service_role`, `sb_secret_…`)는 로컬 앱 설정이나 GitHub 변수에 넣지 않습니다.

## Supabase 프로젝트와 본인 계정 설정

1. Supabase 프로젝트를 만들고 Authentication 설정에서 공개 회원가입과 익명 로그인을 끕니다. 이메일·비밀번호 로그인은 켜 둡니다. 프로젝트에서 비밀번호 재설정 메일을 실제로 받으려면 Authentication의 SMTP 설정을 확인합니다.
2. SQL Editor에서 [지원 기록 마이그레이션](supabase/migrations/20261206000000_applications.sql)과 [전형 이력 마이그레이션](supabase/migrations/20261206010000_application_history.sql)을 순서대로 한 번씩 실행합니다. 기존 프로젝트에는 아직 적용하지 않은 마이그레이션만 실행합니다. CLI로 관리하는 경우 프로젝트를 연결한 후 `supabase db push`로 미적용 마이그레이션을 적용할 수 있습니다.
3. **Authentication → Users → Add user**에서 본인 이메일과 비밀번호로 계정을 하나 만들고 사용자 UUID를 확인합니다. 본인 주소로 이메일 확인을 완료하거나, 본인 계정임을 확인한 뒤 관리자 화면의 자동 확인 옵션을 사용합니다.
4. SQL Editor에서 아래 UUID를 본인 계정 값으로 바꿔 실행합니다. UUID를 소스에 커밋할 필요는 없습니다.

   ```sql
   insert into career_private.owner (user_id)
   values ('00000000-0000-0000-0000-000000000000');
   ```

5. **Authentication → URL Configuration**에서 Site URL을 실제 앱 주소로 지정합니다. Redirect URLs에는 로컬 개발용 `http://localhost:5173/reset-password/`와 배포용 `https://<계정>.github.io/<저장소>/reset-password/`를 필요한 경우 각각 등록합니다. 주소의 끝 슬래시까지 일치시킵니다.

지정 계정이 없으면 개인 데이터 테이블 접근이 기본적으로 차단됩니다. `applications`의 RLS는 행 소유자와 지정 계정이 모두 요청의 인증 ID와 일치할 때만 조회·등록·수정·삭제를 허용합니다. 다른 인증 계정은 자신의 UUID로도 행을 만들 수 없습니다. 날짜를 모르는 지원은 지원일을 비운 채 전형 단계·결과·전체 상태를 저장할 수 있습니다.

전형 이력의 조회·추가·수정에는 연결된 지원 기록의 접근 정책이 적용됩니다. 지원 기록을 삭제하면 그 기록의 전형 이력도 함께 삭제됩니다.

## 가상 데이터 통합 테스트

Docker와 Supabase CLI를 준비한 뒤 프로덕션과 분리된 환경에서 다음 명령을 실행합니다. 프로젝트의 `supabase/config.toml`은 공개 회원가입과 익명 로그인을 끕니다.

```sh
supabase start -x imgproxy,edge-runtime,logflare,vector,supavisor
npx playwright install chromium
```

기본 이미지 레지스트리의 접근이 제한된 환경에서는 CLI 2.76.15 기준으로 `SUPABASE_INTERNAL_IMAGE_REGISTRY=docker.io`를 시작 명령 앞에 지정해 공식 Docker Hub 이미지를 사용할 수 있습니다.

1. `supabase status`에 표시되는 로컬 API URL과 공개 키를 `.env.local`에 넣습니다.
2. `PAGES_BASE=/career-tracker/ npm run build`로 빌드하고 별도 터미널에서 `PAGES_BASE=/career-tracker/ npm run preview`를 실행합니다.
3. 통합 테스트 프로세스에만 로컬 키를 `TEST_ANON_KEY`, `TEST_SERVICE_KEY`로 전달한 뒤 `npm run test:local`을 실행합니다. 관리자 키는 `VITE_` 변수에 넣지 않습니다. 시스템 Chromium을 쓰는 경우 `TEST_CHROMIUM_PATH`로 실행 파일을 지정합니다.

테스트는 루프백 주소와 지정 계정이 없는 로컬 DB만 사용합니다. 실행 중 가상 본인 계정과 다른 계정을 만들고 끝나면 계정과 연결된 기록을 정리합니다.
기존 로컬 DB의 마이그레이션을 갱신하려면 `supabase migration up --local`을 실행합니다.

## GitHub Pages 배포 준비

저장소의 **Settings → Pages → Build and deployment**에서 소스를 **GitHub Actions**로 선택합니다. **Settings → Secrets and variables → Actions → Variables**에 `VITE_SUPABASE_URL`과 공개 `VITE_SUPABASE_PUBLISHABLE_KEY`를 등록할 수 있습니다. 목적지 URL을 Supabase에 등록한 후 **Career Tracker Pages** 워크플로를 수동 실행합니다. 저장소 변수가 설정되어 있지 않으면 실행 화면에서 `supabase_url`과 `supabase_publishable_key`에 공개 설정을 직접 입력합니다.

워크플로는 저장소 하위 경로를 Vite에 전달하며 `career-tracker/dist/`만 게시합니다. 지원 상세 주소는 `#/applications/<ID>`로 유지하므로 새로고침 시에도 동일한 HTML에서 열립니다. 비밀번호 재설정은 배포 폴더 안의 `reset-password/` 페이지에서 처리합니다. 원본 시트, 백업, 개인 기록은 프로젝트나 배포 파일에 포함하지 않습니다.

## 이번 단계 검증 결과

Supabase CLI 2.76.15와 Docker로 로컬 Auth·PostgREST·PostgreSQL을 실행하고 Chromium에서 가상 데이터로 확인했습니다.

- 지정 계정으로 날짜 없는 서류 탈락 기록을 등록하고 수정했습니다. 상세 URL 새로고침과 같은 URL에서 재로그인한 뒤에도 기록이 유지됐습니다.
- 날짜가 있는 전형 이력과 날짜가 없는 이력을 추가하고, 전형일과 결과를 수정했습니다. 날짜순 정렬, 새로고침 후 저장 상태, 지원 상세의 현재 단계와 전체 상태를 확인했습니다.
- 비로그인 화면과 두 번째 계정 화면에서 기록이 표시되지 않았습니다. API에서 비로그인 조회·등록·수정·삭제가 거부됐고, 두 번째 계정은 본인 ID를 사용해도 행을 등록할 수 없었습니다. 지정 계정의 소유권 변경 시도도 거부됐습니다.
- 전형 이력도 비로그인 사용자와 두 번째 계정의 접근이 차단됐습니다. 이력이 다른 지원 기록으로 이동할 수 없고 지원 삭제 시 연결된 이력도 삭제됨을 확인했습니다.
- 공개 회원가입과 익명 로그인이 거부됐습니다. 로컬 재설정 링크에서 비밀번호를 변경하고 새 비밀번호로 로그인했습니다.
- 390px 화면과 GitHub Pages 하위 경로 빌드를 확인했습니다. `dev`, `check`, `build`, `preview`를 실행했습니다.

호스팅 Supabase 프로젝트의 설정·권한, 실제 이메일 전달, GitHub Pages 실배포는 이 검증 범위에 포함되지 않았습니다.
