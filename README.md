# FootyLive — Phân tích, dự đoán & theo dõi trực tiếp bóng đá

Đồ án: *Xây dựng hệ thống Web phân tích, dự đoán xác suất kết quả và theo dõi trực tiếp trận đấu bóng đá ứng dụng Machine Learning.*

| Module | Ở đâu trong code |
|---|---|
| 1. Phân tích trước trận (template) | `backend/app/services/preview_text.py` |
| 2. Dự đoán 1X2 + Top 3 tỉ số | `backend/app/ml/` (features, train, poisson, predictor) + `services/prediction.py` |
| 3. Theo dõi trực tiếp | `services/sync.py` (Job 1 + Job 2), `services/football_api.py` (adapter + quota), `hub.py` + `/ws/...` |
| Giao diện | `frontend/src/pages/*` (React + Vite + Tailwind) |

## Chạy lần đầu (Windows, PowerShell)

### Backend
```powershell
cd backend
python -m venv .venv
.venv\Scripts\pip install -r requirements.txt
copy .env.example .env
.venv\Scripts\python -m app.ml.data              # tải CSV football-data.co.uk (2018 -> nay)
.venv\Scripts\python -m app.ml.train --register  # huấn luyện + đánh giá + đăng ký mô hình
.venv\Scripts\python -m app.seed                 # DB demo từ kết quả thật + trận live giả lập
.venv\Scripts\python -m uvicorn app.main:app --reload --port 8000
```
Tài liệu API: http://localhost:8000/docs

### Frontend
```powershell
cd frontend
npm install
npm run dev
```
Mở http://localhost:5173

Nếu backend chạy ở cổng khác 8000 (ví dụ 8001), báo cho frontend biết trước khi `npm run dev`:
```powershell
$env:API_PORT=8001; npm run dev
```

## Chạy nhanh bằng database demo có sẵn (không cần Docker, không cần API key)

Repo kèm sẵn `backend/football_demo.db` (SQLite) gồm kết quả thật 2 mùa, trận mẫu
Crystal Palace 2–1 Manchester United đầy đủ thống kê/đội hình và các trận "hôm nay" mô phỏng.
```powershell
cd backend
$env:DEMO="true"; $env:SEASON="2026"; $env:DATABASE_URL="sqlite:///./football_demo.db"
.venv\Scripts\python -m uvicorn app.main:app --reload --port 8000
```
`DEMO=true` bắt buộc chạy chế độ demo kể cả khi `.env` có API key (không tốn quota).
Lưu ý: trong PowerShell, `$env:API_FOOTBALL_KEY=""` **xoá** biến chứ không đặt rỗng, nên không dùng cách đó để bật demo.

Các trận "hôm nay" được tạo theo giờ lúc seed; muốn làm mới (cần CSV ở `backend/data/raw`):
```powershell
$env:DEMO="true"; $env:SEASON="2026"; $env:DATABASE_URL="sqlite:///./football_demo.db"
.venv\Scripts\python -m app.seed
```

## Chế độ demo và chế độ thật

* **Demo** (khi `DEMO=true` hoặc `API_FOOTBALL_KEY` trống): dữ liệu lịch sử là kết quả thật từ CSV; các trận "hôm nay" là giả lập, mỗi 10 giây trôi 1 phút, có bàn thắng, thẻ và thay người ngẫu nhiên, đẩy xuống trình duyệt qua WebSocket. Dùng khi bảo vệ mà không có trận nào đang đá.
* **Thật**: điền `API_FOOTBALL_KEY` vào `backend/.env` rồi khởi động lại. Job 1 đồng bộ lịch cả mùa (1 request/giải, 6 giờ/lần), Job 2 polling live (1 request cho tất cả trận live của các giải trong `LIVE_LEAGUE_IDS`, chỉ chạy khi có trận live).
  * Nhập dữ liệu mùa trước để có lịch sử đối đầu: `python -m app.cli backfill 2025`
  * Xem quota: `python -m app.cli quota`
  * ⚠ Gói free của API-Football có thể chỉ cho truy cập một số mùa giải. Hãy thử `sync` ngay khi có key.

### Ngân sách quota (free ~100 request/ngày)
| Việc | Request/ngày |
|---|---|
| Job 1: lịch + vua phá lưới, 3 giải × 2 request × 4 lần/ngày | 24 |
| Job 2: `LIVE_POLL_SECONDS=180`, 1 trận live kéo dài ~2 giờ | ~40 |
Khi số request còn lại ≤ `API_SAFETY_MARGIN`, mọi lệnh gọi sẽ tự dừng để tránh lỗi 429.

## Dữ liệu thật với gói API trả phí (Pro: 7.500 request/ngày)

Trong `backend/.env`: điền `API_FOOTBALL_KEY`, `DEMO=false`, `SEASON=2026`, `DATABASE_URL=sqlite:///./football_api.db`.
Nạp dữ liệu lần đầu (khoảng 40 request):
```powershell
.venv\Scripts\python -m app.cli leagues        # danh sách ~1.200 giải đấu API đang có
.venv\Scripts\python -m app.cli sync           # lịch mùa hiện tại của 5 giải lớn + lịch theo ngày mọi giải
.venv\Scripts\python -m app.cli backfill       # lịch sử 2022-2025 của 5 giải lớn (HISTORY_SEASONS)
.venv\Scripts\python -m app.cli retro --season 2026   # nhận định hồi cứu cho các trận đã đá
```
Khi chạy, backend tự động:
* lấy lịch theo ngày của **mọi giải** (từ 2 ngày trước tới 7 ngày sau) mỗi giờ; chọn ngày khác trên trang Lịch thi đấu sẽ tải ngày đó ngay;
* cập nhật mọi trận đang đá mỗi 60 giây (`/fixtures?live=all`);
* khi mở trang trận: tải diễn biến, thống kê, đội hình, cầu thủ vắng mặt, lịch sử đối đầu (`/fixtures/headtohead`) và lịch các đội;
* khi mở trang đội: tải toàn bộ trận của đội trong mùa ở mọi giải và cúp;
* khi mở trang giải: tải lịch cả mùa và bảng xếp hạng chính thức của giải đó;
* 5h30 mỗi sáng: tải lại CSV mùa hiện tại và tạo nhận định hồi cứu cho trận vừa đá.
Mọi kết quả được lưu trong bảng `api_cache` để không gọi lặp lại.

## PostgreSQL thay cho SQLite
```powershell
docker compose up -d db
```
Rồi trong `backend/.env` đặt `DATABASE_URL=postgresql+psycopg://football:football@localhost:5432/football` và chạy lại `python -m app.seed`.

## Mô hình
* Chia dữ liệu theo **mùa giải** (không chia ngẫu nhiên): train các mùa cũ, mùa áp chót để early-stopping, mùa gần nhất đã đá xong để test.
* So sánh XGBoost, LightGBM và Logistic Regression với baseline. Chọn mô hình có **log loss** thấp nhất, sau đó huấn luyện lại trên toàn bộ dữ liệu để dùng thật.
* Feature (25): Elo, phong độ 5/10 trận, phong độ sân nhà/sân khách, đối đầu 5 trận, số ngày nghỉ. Tất cả chỉ tính từ các trận **trước** thời điểm trận đấu (`ml/features.py`).
* Tỉ số: 2 PoissonRegressor (λ chủ, λ khách) + hệ số ρ Dixon-Coles → ma trận tỉ số → Top 3.
* Ghép tên đội API ↔ CSV: `backend/app/ml/team_aliases.json`.
