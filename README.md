# Tuấn PC Mobile

Máy tính ảo x86 chạy trong Safari trên iPhone (dựa trên [v86](https://github.com/copy/v86)), cài được ra màn hình chính như một ứng dụng (PWA).

**Địa chỉ:** https://vks-kv3.github.io/tuanpc-mobile/

## Cài lên iPhone
Mở địa chỉ trên bằng Safari → nút Chia sẻ → **Thêm vào MH chính** → đặt tên *Tuấn PC* → Thêm.

## Dùng
- **Thử ReactOS**: hệ điều hành miễn phí, mã nguồn mở, giao diện và cách dùng giống Windows (tải từ trang chính thức khi build). Khi hiện bảng ngôn ngữ bấm Enter, rồi chọn "Run ReactOS LiveCD".
- **Thử KolibriOS**: hệ điều hành đồ họa miễn phí, nhẹ (kèm sẵn).
- **Thử FreeDOS**: khởi động thử đĩa mềm FreeDOS (đã kèm sẵn).
- **Khởi động ISO / ổ cứng**: chọn tệp `.iso` hoặc ảnh ổ cứng RAW của anh (tệp chỉ đọc trên máy, không tải lên mạng). Phù hợp DOS, Windows 95/98; Windows XP trở lên quá nặng.
- **Lưu trạng thái** lưu vào bộ nhớ Safari trên máy; phục hồi cần cùng RAM và chọn lại đúng tệp ảnh đĩa. Không thay cho sao lưu ổ đĩa.
- Bàn di chuột: vuốt để di chuyển, chạm một ngón = nhấp trái, chạm hai ngón = nhấp phải.

## Triển khai
GitHub Actions (`.github/workflows/deploy.yml`) tải thư viện v86, BIOS và ảnh FreeDOS rồi xuất bản lên GitHub Pages mỗi lần có thay đổi ở nhánh `main`.

> Kho này để công khai: không đưa tài liệu nghiệp vụ hay dữ liệu mật vào đây.
