# 📒 Sổ Chi Tiêu & Công Nợ (Next.js + Google Sheets)

Ứng dụng Web quản lý chi tiêu cá nhân và sổ ghi nợ nhập liệu thủ công trực tiếp theo cấu trúc cột của **Google Sheets**, xây dựng bằng **Next.js (App Router), TypeScript, Tailwind CSS và shadcn/ui**.

## Tính năng chính

- 🔐 **Xác thực Số điện thoại & Mật khẩu/PIN**: Chỉ số điện thoại `ALLOWED_PHONE` khớp và đúng `APP_PASSWORD` trong `.env` mới vào được trang (cookie `HttpOnly` ký HMAC-SHA256 gắn theo SĐT).
- 📝 **Sổ Chi Tiêu (6 cột chuẩn Google Sheet)**: Nhập trực tiếp các cột `Mã GD`, `Thời Gian`, `Loại`, `Số tiền`, `Đơn vị`, `Mô Tả`, lọc theo tháng/năm/loại và xóa dòng.
- 📒 **Sổ Ghi Nợ (8 cột chuẩn Google Sheet)**: Nhập trực tiếp `Mã GD`, `Thời gian ghi`, `Thời gian nợ`, `Người vay/ Chủ nợ`, `Số tiền`, `Đơn vị`, `Ghi chú`, `Trạng thái`; hỗ trợ trả hết, trả 1 phần, hoàn tác chưa trả và xóa dòng.
- 📊 **Tổng hợp số liệu thực**: Tính Tổng chi, Tổng thu, Số dư tháng, Tổng chi/thu hôm nay và Tổng nợ chưa trả trực tiếp từ dữ liệu Google Sheets.

## Cài đặt & Chạy Local

1. Cài đặt thư viện:
   ```bash
   npm install
   ```
2. Cập nhật file `.env` (tham khảo `.env.example`), đảm bảo có:
   - `ALLOWED_PHONE` — số điện thoại duy nhất được phép đăng nhập
   - `APP_PASSWORD` — mật khẩu / PIN đăng nhập Web App
   - `SPREADSHEET_ID_OR_NAME` và `credentials.json` (hoặc `GOOGLE_CREDENTIALS_JSON`)
3. Chạy phát triển:
   ```bash
   npm run dev
   ```
4. Build production:
   ```bash
   npm run build
   npm start
   ```
