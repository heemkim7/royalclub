# 로열 미라지 3D 홀덤 에셋 라이선스

가상 호텔 **로열 미라지 / ROYAL MIRAGE** 는 실존 호텔 상표를 사용하지 않는 프로젝트 전용 브랜드입니다.

## MakeHuman / MPFB2

- 인체 베이스 메시, Game Engine 스켈레톤, 의상·헤어·눈 베이스 팩
- 라이선스: **CC0 1.0 Universal** (퍼블릭 도메인)
- 출처: MakeHuman Community / MPFB2 Blender Extension
- 상업적 이용 가능

## Draco 압축

- `KHR_draco_mesh_compression` 지오메트리 인코딩
- 라이선스: **Apache License 2.0**
- 출처: Google Draco (런타임 디코더는 three.js와 함께 `public/3d/draco/`에 포함)

## 프로젝트 자체 제작

- 카지노 씬, 테이블, 칩, 카드, 샹들리에, 커스텀 애니메이션
- 런타임 텍스처: 펠트 알베도/범프/라이트맵, 52장 카드 아틀라스, 카드 뒷면, 칩, 딜러 버튼, 카지노 백드롭
- 플로어 스틸 `stills/floor_join_table3_1080p`
- 라이선스: 프로젝트 소유 (royalclub)

## 런타임 최적화

- 원본 PNG/JPEG 텍스처는 로딩을 위해 WebP로 변환했습니다.
- `opp_elena.glb`의 헤어 카드 텍스처(3600² PNG)는 알파를 유지한 채 2048² WebP로 다시 압축했습니다. 메시 스키닝과 애니메이션 클립은 그대로입니다.

## 인트로 영상

- `video/intro.mp4` 는 Blender Cycles 인트로(1280×720, 24 fps, 26초)입니다. 데스크톱은 CRF 20, 모바일은 `intro_mobile.mp4`(CRF 23)를 씁니다.
- 파일이 없으면 플로어 스틸과 카메라 푸시인으로 대체합니다.
