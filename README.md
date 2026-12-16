# Muse AI Video Creator

Ứng dụng Windows dựng video dọc, ngang hoặc vuông từ một ý tưởng tiếng Việt hoặc ID sản phẩm TikTok Shop. Chỉ cần một tài khoản Muse AI để tạo kịch bản, hình và video. Tài khoản phải có quyền dùng các tính năng tương ứng và đủ lượt. Ứng dụng không cần Gemini, SimVids hay tài khoản dịch vụ lồng tiếng riêng.

## Dùng bản Windows cá nhân

1. Giải nén toàn bộ gói. Cài Chrome nếu máy chưa có. Đóng các bản Muse Studio đang mở.
2. Chạy **Muse AI Video Creator.exe**. Vào **Tài khoản Muse → Kết nối Muse Studio → Đăng nhập Muse**. Chỉ nhập mật khẩu hoặc mã xác nhận trên trang Muse trong Chrome. Giữ Studio và Chrome mở khi tạo video.
3. Nhập ý tưởng hoặc chọn **Nhập ZIP / XLSX** với báo cáo **Tất cả thông tin** của TikTok Seller Center. Nhập ID sản phẩm hoặc ID SKU đầy đủ. Xem lại tên, giá, biến thể và ảnh. Lần nhập mới thay thế danh mục cũ.
4. Chọn **Muse tự chọn** để Muse chọn người mẫu trưởng thành theo sản phẩm, **Mẫu của tôi** để dùng ảnh chân dung có sự đồng ý, hoặc **Không mẫu**. Ảnh riêng chỉ dùng cho dự án được chọn. Khi có sản phẩm, có thể để trống ô ý tưởng.
5. Chọn thời lượng 10, 20, 30 hoặc 40 giây, tỷ lệ, phong cách và giọng nói. Bấm tạo rồi xác nhận sử dụng lượt. Thử 10 giây trước để kiểm tra.
6. Vào **Thư viện** để xem tiến độ, mở thư mục hoặc lưu MP4. Xem thêm [hướng dẫn](HUONG-DAN.txt).

## Quy trình

- Muse-Spark viết kịch bản có cấu trúc. Hình ảnh mở đầu được tạo với ảnh sản phẩm và người mẫu nếu đã chọn.
- Mỗi cảnh tiếp nhận khung cuối của cảnh trước và các ảnh tham chiếu. Hệ thống lưu mã tác vụ để tiếp tục khi mất kết nối ngắn. Muse Studio có thể quên tác vụ đang chạy sau khi đóng ứng dụng. Kiểm tra thư viện Muse trước khi gửi lại.
- FFmpeg chuẩn hóa và nối video. Lớp chữ chuyển động và nhạc nền tùy chọn được dựng trên máy. Đầu ra cá nhân là MP4 H.264/AAC 30 fps, cạnh ngắn 1080 px. Ứng dụng kiểm tra tệp trước khi báo hoàn tất.
- Phát âm, độ giống người mẫu, hình dáng sản phẩm và chất lượng ảnh phụ thuộc vào Muse. Phụ đề theo kịch bản và thời lượng từng cảnh, không nhận dạng lại từng từ. Hãy duyệt kỹ trước khi đăng.

## Dữ liệu và tài khoản

Danh mục được đọc ngay trong ứng dụng. Bộ đọc hỗ trợ mẫu TikTok có trang Template, cột product_id, sku_id, product_name, main_image và image_2 đến image_9. Chỉ đọc giá trị ô, không chạy công thức. ID luôn là chuỗi. Ảnh được tải trực tiếp từ các máy chủ ảnh TikTok được hỗ trợ. Nếu URL hết hạn, xuất lại báo cáo. Gỡ file sẽ xóa danh mục đã lưu ở ứng dụng.

Khi xác nhận tạo video, nội dung đã chọn và ảnh tham chiếu được gửi qua Muse Studio tới Muse. Quản lý phiên đăng nhập ở Muse Studio. Dữ liệu dự án gồm ảnh và video được lưu trong thư mục Videos/Muse Creator. Bấm Dừng trên máy không đảm bảo Muse hủy yêu cầu đã nhận.

## Chạy thử từ mã nguồn

Cần Node.js 22.12 trở lên, npm, FFmpeg và FFprobe có trong PATH. Chạy từng lệnh sau từ thư mục gốc.

```sh
npm ci
npm test
npm run preview
```

Mở http://127.0.0.1:3000. Bản web kiểm tra được danh mục, giao diện chọn mẫu và chế độ Motion mẫu với cảnh khinh khí cầu, chữ, nhạc và MP4 540p. Bản web không nhận tài khoản Muse hay ảnh người mẫu để tạo video AI. Các nút tải bộ cài và mã nguồn cần tệp riêng trên máy chủ, lần lượt là `../dist/Muse-AI-Video-Creator-Win-x64.zip` và `../dist/Muse-Creator-source.zip`. Chỉ triển khai bản web trong môi trường riêng có xác thực. Video mẫu được lưu tại thư mục preview-data cạnh dự án.

## Tự đóng gói Windows x64

Mã công khai có bộ ghép cảnh và hiệu ứng độc lập. Để kết nối Muse, dùng bản Muse Studio 1.2.0 Standard tương thích mà bạn được phép sử dụng, cùng FFmpeg và FFprobe cho Windows có libx264 và AAC. Script kiểm tra SHA-256 của bản Studio và Electron trước khi đóng gói. Ví dụ trong PowerShell tại thư mục gốc của dự án, trên máy đã cài Node.js và npm.

```powershell
.\build-windows.ps1 -MuseAsar 'D:\Muse-Studio-1.2.0\resources\app.asar' -FfmpegFolder 'D:\ffmpeg\bin'
```

Mở thư mục mới bên trong build. Gói cá nhân có thêm các thành phần đã được người dùng cung cấp. Mã, bộ cài và dữ liệu riêng của bên thứ ba không đi kèm kho công khai. Xem [thông tin thành phần](NOTICE.md).

## Kiểm thử

Lệnh `npm test` dùng ảnh và video hình học tạo tại chỗ để kiểm tra truyền ảnh mẫu, ảnh sản phẩm, nối khung cuối, phục hồi sự cố, hủy và xuất MP4 hai cảnh. Không gửi yêu cầu tính lượt thật. Xác thực tài khoản và tạo video thực tế cần được kiểm tra trên Windows với phiên Muse hợp lệ.
