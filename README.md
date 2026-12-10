# VPS Control

Bảng điều khiển **kiểu macOS** để theo dõi nhiều VPS cùng lúc. Số liệu lấy từ [Beszel](https://github.com/henrygd/beszel)
(hub + agent); VPS Control chỉ là giao diện, không sửa gì Beszel, nên Beszel vẫn tự cập nhật bình thường.

- **Desktop**: thanh menu, dock phóng to khi rê chuột, biểu tượng máy chủ trên màn hình, hình nền, giao diện sáng/tối.
- **Cửa sổ** kéo thả, đổi cỡ, ba nút đóng/thu nhỏ/phóng to; vị trí được nhớ lại.
- **Tổng quan**: thẻ cho từng máy với vòng CPU, RAM, ổ đĩa; lọc máy đang chạy hoặc có vấn đề.
- **Activity Monitor**: bảng tất cả máy, sắp xếp theo CPU, RAM, ổ đĩa, mạng.
- **Cửa sổ máy chủ**: thông tin máy, biểu đồ CPU, tải, bộ nhớ, swap, ổ đĩa, đọc/ghi, mạng, Docker, theo khoảng
  thời gian từ trực tiếp (mỗi giây) đến 30 ngày.
- **Spotlight** (`Ctrl K`) để tìm và mở máy; cảnh báo đang bật hiện trên thanh menu.
- **Quản lý máy** ngay trong giao diện: nút **+** trên dock để thêm máy (hiện sẵn lệnh cài agent và lệnh mở cổng),
  chuột phải vào một máy để sửa, tạm dừng hoặc xoá.
- **Cảnh báo** trong cửa sổ mỗi máy (mất kết nối, CPU, RAM, ổ đĩa, băng thông, nhiệt độ, tải) và **Thông báo** trong
  Cài đặt (Telegram, Discord, ntfy, Slack, email), có nút gửi thử.
- **Tệp** trong cửa sổ mỗi máy: xem thư mục, đọc và tải tệp về qua SFTP, giống Termius. Chỉ đọc, không sửa hay xoá.
  VPS Control có khoá SSH riêng (tạo lần chạy đầu, nằm trong `/var/lib/vps-control`); lần đầu mở mục Tệp sẽ hiện lệnh
  thêm khoá đó vào `~/.ssh/authorized_keys` của user bạn chọn trên VPS. VPS Control chỉ thấy những gì user đó thấy. Khoá
  của máy được tin ở lần kết nối đầu; nếu sau đó khoá đổi, VPS Control dừng lại và hỏi.

Mọi việc làm được trong VPS Control, nên không cần mở trang Beszel; Beszel chỉ chạy ngầm để thu số liệu.

## Cách hoạt động

```
Trình duyệt ──► vps-control (127.0.0.1:18092) ──/api──► Beszel hub (127.0.0.1:18091) ◄── agent trên từng VPS
                         └──/vpsc──► SFTP (cổng 22) tới từng VPS, cho mục Tệp
```

`vps-control` là một file chạy duy nhất (Go) chứa sẵn giao diện, và chuyển mọi lời gọi `/api` sang Beszel hub. Đăng nhập
bằng tài khoản Beszel. Cả hai chỉ nghe trong nội bộ server; xem từ máy mình qua SSH tunnel.

## Cài lên server

Cần có Beszel hub đang chạy trên server (mặc định `127.0.0.1:18091`).

```bash
curl -fsSL https://raw.githubusercontent.com/Nguyen-DucAnh/VPS-Control/main/deploy/install.sh -o install-vps-control.sh
sudo bash install-vps-control.sh
```

Script tải bản phát hành mới nhất (Linux amd64 hoặc arm64), kiểm tra checksum, tạo user `vps-control` và service
`vps-control`. Đổi cổng hoặc địa chỉ hub bằng biến môi trường: `sudo LISTEN=127.0.0.1:18100 HUB_URL=http://127.0.0.1:8090 bash install-vps-control.sh`.
Chạy lại script để cập nhật; `sudo bash install-vps-control.sh -u` để gỡ.

Lần đầu vào, mở Cài đặt › Thêm máy và điền IP công khai của server này, để lệnh mở cổng cho máy mới có sẵn IP.

Tạo SSH tunnel cổng `18092` (ví dụ Termius: Port Forwarding, Local `18092` → `127.0.0.1:18092`) và mở
<http://127.0.0.1:18092>.

## Phát triển

Cần Node 24, pnpm 10 và Go.

```bash
pnpm --dir web install
HUB_URL=http://127.0.0.1:18091 pnpm --dir web dev     # giao diện ở http://localhost:5173, /api chuyển sang hub
pnpm --dir web build && go build -o vps-control .     # một file chạy chứa cả giao diện
./vps-control -listen 127.0.0.1:18092 -hub http://127.0.0.1:18091
```

Bản phát hành: đẩy một tag `v*` (ví dụ `git tag v0.1.0 && git push origin v0.1.0`); GitHub Actions build cho Linux
amd64/arm64 và tạo release.

## Ghi nhận

- Số liệu, tên trường và cách đọc lịch sử theo client của [Beszel](https://github.com/henrygd/beszel) (MIT).
- Ý tưởng desktop, dock và cửa sổ nổi học từ chế độ Desktop của [CoPanel](https://github.com/phuspeed/CoPanel); code
  giao diện viết mới, không chép từ CoPanel.
