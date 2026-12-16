# Muse AI Video Creator · 3 trong 1

**[Tải bản Windows v1.1.0 · 64-bit](https://github.com/Do17032005/muse-ai-video-creator/releases/download/v1.1.0/Muse-AI-Video-Creator-v1.1.0-Win-x64.zip)** · [Tất cả phiên bản](https://github.com/Do17032005/muse-ai-video-creator/releases) · [Bản v1.0.0](https://github.com/Do17032005/muse-ai-video-creator/releases/tag/v1.0.0)

Gói Windows cá nhân được mã hóa. Dùng 7-Zip hoặc WinRAR và mật khẩu đã gửi riêng cho chủ kho. Mỗi bản phát hành có tệp `SHA256SUMS.txt` để kiểm tra bản tải về. Mã nguồn công khai có thể tải mà không cần mật khẩu.

Bản Windows 1.1.0 tập trung quy trình tạo video trong một cửa sổ. Với chế độ AI, chỉ cần tài khoản Muse có quyền tạo nội dung và đủ lượt. Chế độ Motion dựng video từ ảnh trên máy.

| Thành phần trong bản cá nhân | Thao tác trong Creator |
| --- | --- |
| Muse Studio Standard 1.2.0 | Đăng nhập Muse, quản lý tài khoản, viết kịch bản, tạo ảnh và video, kiểm tra hạn mức, xem tệp gốc |
| SimVids 0.1.9 | Chia cảnh 10 giây, chuyển khung cuối sang cảnh tiếp theo, nối đoạn và cân âm |
| STK Motion 2.5D | Chuyển động nhiều lớp, lướt ngang, thu phóng, tiêu đề và phụ đề động |

Bản tích hợp tập trung vào các chức năng phục vụ quy trình trên. Mã nguồn trên nhánh `main` dùng phần dựng độc lập. Các thành phần riêng của ba công cụ chỉ có trong gói Windows được mã hóa.

## Bắt đầu trên Windows

1. Thoát bản cũ, giải nén toàn bộ ZIP vào thư mục mới và mở **Muse AI Video Creator.exe**. Không cần mở ba ứng dụng riêng.
2. Bấm **Đăng nhập Muse** ở góc trên bên phải. Chỉ xác thực trên trang Muse trong Chrome hoặc Edge. Giữ phiên trình duyệt mở khi tạo video AI. Creator tự khởi động mô-đun Muse khi cần và lưu phiên riêng trên máy. Có thể cần đăng nhập lại lần đầu sau khi cập nhật.
3. Mở **Tài khoản Muse** để chọn tài khoản tạo hình và video, kiểm tra hạn mức, thêm, tạm ngưng, đăng nhập lại hoặc gỡ khỏi danh sách. Nếu dùng nhiều tài khoản, Muse có thể tự chọn tài khoản viết kịch bản trong số các tài khoản đang hoạt động.
4. Chọn **Muse AI** và nhập ý tưởng hoặc chọn **Nhập ZIP / XLSX** rồi dán ID sản phẩm hay SKU trong báo cáo **Tất cả thông tin** của TikTok Seller Center. Kiểm tra ảnh, giá và biến thể. Khi có ID, có thể để trống ý tưởng.
5. Chọn **Muse tự chọn** cho người mẫu trưởng thành phù hợp, **Mẫu của tôi** cho ảnh chân dung đã được cho phép hoặc **Không mẫu**. Chọn tỷ lệ, phong cách, nhạc và giọng nói. Mặc định Muse viết kịch bản. Bật **Tự viết từng cảnh** nếu muốn tự nhập hình ảnh, hành động và lời thoại.
6. Chọn 10, 20, 30 hoặc 40 giây và xác nhận sử dụng lượt. Vào **Thư viện** để theo dõi, xem **Tệp gốc Muse** hoặc lưu bản MP4. Xem thêm [hướng dẫn và xử lý lỗi đăng nhập](HUONG-DAN.txt).

## Dựng và chỉnh sửa trên máy

- **Motion 2.5D** dùng ảnh sản phẩm từ danh mục hoặc tối đa 8 ảnh riêng. Có thể dùng dấu `|` để chia chữ giữa các cảnh. Nếu không có ảnh, nền mặc định là cảnh khinh khí cầu. Không dùng lượt Muse.
- Trong **Thư viện**, mở một video AI đã hoàn tất, chọn **Chữ & nhạc** để sửa tiêu đề và phụ đề hoặc bật tắt nhạc nền. Creator dùng lại bản ghép gốc trên máy, giữ nguyên giọng nói và xuất một dự án mới. Giữ tệp `joined-muse.mp4` trong thư mục dự án.
- Tệp đầu ra MP4 H.264/AAC 30 fps có cạnh ngắn 1080 px. Phụ đề theo kịch bản và thời lượng cảnh. Hãy kiểm tra phát âm, độ giống mẫu, hình dáng và thông tin sản phẩm trước khi đăng.

## Dữ liệu và tài khoản

Danh mục được đọc ngay trong ứng dụng. Bộ đọc hỗ trợ mẫu TikTok có trang Template, cột product_id, sku_id, product_name, main_image và image_2 đến image_9. Chỉ đọc giá trị ô, không chạy công thức. ID luôn là chuỗi. Ảnh được tải trực tiếp từ các máy chủ ảnh TikTok được hỗ trợ. Nếu URL hết hạn, xuất lại báo cáo. Gỡ file sẽ xóa danh mục đã lưu ở ứng dụng.

Khi xác nhận tạo video AI, nội dung và ảnh tham chiếu được gửi đến Muse. Bộ điều phối dùng các mô-đun xử lý từ gói Muse đã kiểm tra SHA-256, với kiểm tra quyền của bản Standard, phiên nội bộ tách biệt và cơ chế mã hóa của hệ điều hành. Giao diện Creator không thu mật khẩu. Gỡ tài khoản chỉ gỡ khỏi danh sách trên máy. Dữ liệu dự án gồm ảnh và video được lưu trong thư mục Videos/Muse Creator. Bấm Dừng trên máy không đảm bảo Muse hủy yêu cầu đã nhận.

## Chạy thử từ mã nguồn

Cần Node.js 22.12 trở lên, npm, FFmpeg và FFprobe có trong PATH. Chạy từng lệnh sau từ thư mục gốc.

```sh
npm ci
npm test
npm run preview
```

Mở http://127.0.0.1:3000. Bản web kiểm tra được danh mục, giao diện chọn mẫu và chế độ Motion mẫu với cảnh khinh khí cầu, chữ, nhạc và MP4 540p. Bản web không nhận tài khoản Muse hay ảnh người mẫu để tạo video AI. Các nút tải bộ cài và mã nguồn cần tệp riêng trên máy chủ, lần lượt là `../dist/Muse-AI-Video-Creator-Win-x64.zip` và `../dist/Muse-Creator-source.zip`. Chỉ triển khai bản web trong môi trường riêng có xác thực. Video mẫu được lưu tại thư mục preview-data cạnh dự án.

## Tự đóng gói Windows x64

Mã công khai có bộ ghép cảnh và hiệu ứng độc lập. Để tích hợp Muse, dùng bản Muse Studio 1.2.0 Standard tương thích mà bạn được phép sử dụng, cùng FFmpeg và FFprobe cho Windows có libx264 và AAC. Script kiểm tra SHA-256 của bản Studio và Electron trước khi đóng gói. Ví dụ trong PowerShell tại thư mục gốc của dự án, trên máy đã cài Node.js và npm.

```powershell
.\build-windows.ps1 -MuseAsar 'D:\Muse-Studio-1.2.0\resources\app.asar' -FfmpegFolder 'D:\ffmpeg\bin'
```

Mở thư mục mới bên trong build. Gói cá nhân có thêm các thành phần đã được người dùng cung cấp. Mã, bộ cài và dữ liệu riêng của bên thứ ba không đi kèm kho công khai. Xem [thông tin thành phần](NOTICE.md).

## Kiểm thử

Lệnh `npm test` mô phỏng quản lý tài khoản, kiểm tra sửa phụ đề và nhạc, dùng ảnh và video hình học tạo tại chỗ để kiểm tra truyền ảnh mẫu, ảnh sản phẩm, nối khung cuối, phục hồi sự cố, hủy và xuất MP4 hai cảnh. Không gửi yêu cầu tính lượt thật. Xác thực tài khoản và tạo video thực tế cần được kiểm tra trên Windows với phiên Muse hợp lệ.
