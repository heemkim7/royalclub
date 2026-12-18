# Royal Vegas Club (royalclub)

실시간 멀티플레이 카드·보드 게임 플랫폼 (`Vite + React + TypeScript + Express + ws`)

## 아키텍처 분리 (정적 프론트엔드 + 상태 유지 실시간 서버)

메모리 기반 방 상태(`RoomInstance`)는 서버리스 인스턴스 교체 시 소실될 수 있으므로, 정적 클라이언트(`dist/`)와 상태 유지 실시간 WebSocket 서버가 분리되어 있습니다.

- `server.ts`: 로컬 개발 및 단일 통합 호스트(AI Studio / Node 단일 서버)용 엔트리포인트 (`Express` + `Vite` + `ws`)
- `src/server/realtimeEngine.ts`: 모든 게임 방 상태·세션 인증(`seatToken`)·핑/퐁·중복 방지(`clientSeq`)·타이머 엔진
- `src/server/httpApp.ts`: `/api/health`, `/api/rooms`, `/api/rooms/:roomId` HTTP API 라우터
- `src/server/standalone.ts`: **Render / Railway / Fly.io** 등 상시 가동 Node 호스트 전용 실시간 서버 (`npm run start:ws`)
- `cloudflare/roomDurableObject.ts`: **Cloudflare Workers + Durable Objects** 어댑터 (`방 코드 1개 = Durable Object 1개`)

---

## 1. Vercel 정적 프론트엔드 + 외부 실시간 서버 연결

Vercel에는 `npm run build` 결과물(`dist/`)만 정적 배포하고, `/api/*` 및 `/ws` 트래픽은 외부 실시간 서버로 전달합니다.

### 방법 A: `vercel.json` 리라이트 + `VITE_WS_URL` (권장)

프로젝트 루트에 아래와 같이 `vercel.json`을 구성하세요. (`<YOUR_WS_SERVER_ORIGIN>`은 실제 배포한 Render/Railway/Fly.io 또는 Cloudflare Workers 도메인으로 교체하고, 비밀값이나 토큰은 절대 코드에 넣지 마세요.)

```json
{
  "rewrites": [
    {
      "source": "/api/:path*",
      "destination": "https://<YOUR_WS_SERVER_ORIGIN>/api/:path*"
    },
    {
      "source": "/ws",
      "destination": "https://<YOUR_WS_SERVER_ORIGIN>/ws"
    },
    {
      "source": "/(.*)",
      "destination": "/index.html"
    }
  ]
}
```

> 참고: Vercel의 표준 HTTP 프록시가 장시간 WebSocket 업그레이드를 유지하지 않는 환경에서는 Vercel 프로젝트 환경변수(Environment Variables)에 `VITE_WS_URL`을 직접 설정하세요.

### 방법 B: `VITE_WS_URL` 환경변수 직접 지정

Vercel 대시보드 → Settings → Environment Variables에 아래 값을 추가합니다.

- `VITE_WS_URL`: `wss://<YOUR_WS_SERVER_ORIGIN>/ws`

클라이언트(`src/hooks/usePokerSocket.ts`)는 `VITE_WS_URL`이 설정되어 있으면 해당 주소로 직접 연결하고, 비어 있으면 현재 호스트의 `/ws`로 연결합니다.

---

## 2. 상시 가동 Node 호스트 배포 (Render / Railway / Fly.io)

1. 빌드 / 의존성 설치:
   ```bash
   npm install
   ```
2. 시작 커맨드 지정:
   ```bash
   npm run start:ws
   ```
3. 환경변수 설정 (비밀값 없이 공개 오리진만 지정):
   - `PORT`: 호스트 제공 포트 (기본 `3001`)
   - `CORS_ORIGIN`: Vercel 정적 프론트엔드 도메인 (예: `https://royalclub.vercel.app`)

---

## 3. Cloudflare Durable Objects (방 코드 1개 = DO 1개)

`cloudflare/roomDurableObject.ts`는 방 코드(`room` 쿼리 또는 경로)를 `env.ROOM_DO.idFromName(roomCode)`로 매핑하여 각 방을 독립된 Durable Object 인스턴스에서 실행합니다.

`wrangler.toml` 예시:

```toml
name = "royalclub-realtime"
main = "cloudflare/roomDurableObject.ts"
compatibility_date = "2025-01-01"

[durable_objects]
bindings = [
  { name = "ROOM_DO", class_name = "RoomDurableObject" }
]

[[migrations]]
tag = "v1"
new_classes = ["RoomDurableObject"]
```

---

## 4. 보안 및 세션 복구 동작 요약

- **추측 불가 `seatToken` 세션**: 방 생성/입장 시 서버가 암호학적 난수 `seatToken`을 발급해 해당 클라이언트(`session` 메시지)에게만 전달하며, 클라이언트는 이를 `localStorage`에 보관합니다.
- **사칭 차단**: 클라이언트가 보낸 `playerId`를 신뢰하지 않으며, 일치하는 `seatToken`이 있을 때만 기존 좌석과 비공개 패를 복구합니다.
- **중복/레이스 방지**: `clientSeq`로 중복 액션을 무시하고, 동일 좌석 재접속 시 이전 소켓의 `close` 이벤트가 새 소켓을 제거하지 못하도록 연결 인스턴스를 검증합니다.
- **방장 복구 및 무제한 턴 이탈 보호**: 방장 연결이 끊기면 다른 유저에게 임시 위임되었다가 원래 방장이 `seatToken`으로 돌아오면 즉시 복원됩니다. 턴 제한이 `무제한(0)`이어도 차례 유저(세븐 포커 초이스·섯다 3장 선택 포함)가 오프라인 상태면 60초 후 자동 진행됩니다.
- **메시지 크기·속도 제한**: 프레임당 최대 `16KB`, 연결당 초당 메시지 횟수 제한을 적용합니다.
