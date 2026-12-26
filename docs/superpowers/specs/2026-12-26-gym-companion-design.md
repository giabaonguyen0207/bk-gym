# Thiết kế Ứng dụng Đồng hành Tập Gym & Dinh dưỡng (Gym Companion / BK Gym Coach)

**Ngày tạo:** 2026-12-26  
**Trạng thái:** Đã rà soát kỹ thuật — Chờ người dùng duyệt  
**Thư mục dự án dự kiến:** `C:\Users\Windows\.gemini\antigravity\scratch\gym-companion`

> **Quy ước đánh dấu trong tài liệu:**
> - `[Người dùng chốt]` — Yêu cầu, thông tin hoặc lựa chọn do người dùng nêu trực tiếp và đã xác nhận.
> - `[Đề xuất thiết kế]` — Quyết định thiết kế mặc định do nhóm thiết kế đề xuất để ứng dụng chạy trọn vẹn và mượt mà; người dùng có thể chỉnh sửa lại bất kỳ mục nào khi duyệt.

---

## 1. Mục đích & Bối cảnh (Intent & Why)

- **Hồ sơ người dùng mục tiêu `[Người dùng chốt]`:**
  - Nam, sinh năm 2007 (19 tuổi tại thời điểm năm 2026), cao `164 cm`, nặng `55 kg` (BMI ~`20,4`).
  - Sinh viên trường Đại học Bách Khoa (lịch học và đồ án/mùa thi dày).
  - Đã nghỉ tập gym khoảng `1 năm`, chuẩn bị đi tập lại theo lộ trình dài `1 năm` (mục tiêu tăng cơ sạch / Lean Bulk lên khoảng `62–65 kg`).
  - Lối ăn uống hằng ngày: **kết hợp ăn cơm nhà và ăn ngoài** — bữa ở nhà do người thân nấu (không tự chọn món cố định), còn bữa ăn ngoài và bữa phụ thì thoải mái lựa chọn.
- **Thiết bị sử dụng `[Người dùng chốt]`:**
  - Điện thoại **iPhone** và **máy tính Windows**.
  - Muốn ứng dụng chạy bằng **web hoặc trên máy tính**, không phải xây dựng/cài đặt app iOS native qua App Store.
- **Lý do xây dựng `[Người dùng chốt]`:**
  - Gom toàn bộ việc theo dõi dinh dưỡng, gợi ý lượng thức ăn & thực đơn, gợi ý bài tập từng buổi (số set, rep, thời gian nghỉ), chia đều lịch tập trong tuần theo khung giờ cụ thể và nhắc nhở đi tập vào **một nơi duy nhất** để giữ kỷ luật và tạo động lực duy trì suốt 1 năm.

---

## 2. Mục tiêu, Ngoài phạm vi & Phản mục tiêu (Goals, Non-Goals, Anti-Goals)

### Mục tiêu (Goals)
1. **Chia lịch tuần & khung giờ `[Người dùng chốt]`:** Chia đều số buổi tập trong tuần (`2–5` buổi) xen kẽ ngày nghỉ, cho đặt khung giờ cụ thể (`từ mấy giờ → đến mấy giờ`) cho từng buổi, kèm chế độ **Tuần thi / Chạy đồ án (2 buổi)** `[Đề xuất thiết kế]`.
2. **Gợi ý chi tiết buổi tập `[Người dùng chốt]`:** Liệt kê bài tập cho từng buổi gồm nhóm cơ, số set, số rep, thời gian nghỉ; hỗ trợ ghi nhận từng set, lưu mức tạ để tăng tải dần (Progressive Overload) và tự chạy đồng hồ đếm ngược thời gian nghỉ `[Đề xuất thiết kế]`.
3. **Tính toán nhu cầu calo & chất dinh dưỡng ngày `[Người dùng chốt]`:** Tự tính lượng calo, đạm (Protein), tinh bột (Carbs), chất béo (Fat) mỗi ngày theo thể trạng và giai đoạn lộ trình 1 năm; tự cập nhật khi người dùng đổi cân nặng hoặc giai đoạn.
4. **Gợi ý thực đơn & thực phẩm hỗ trợ tăng cơ `[Người dùng chốt]`:** Hỗ trợ hai luồng thực tế song song:
   - **Bữa cơm nhà (không tự chọn món):** công cụ **Ghi nhanh mâm cơm gia đình** (chọn số chén cơm + 1–2 món mặn có sẵn trên mâm theo cỡ `Ít / Vừa / Nhiều` + canh/rau) để ước lượng nhanh trong vài giây.
   - **Bữa ăn ngoài & Bữa phụ (thoải mái chọn món):** gợi ý thực đơn 4 bữa và danh mục thực phẩm hỗ trợ phát triển nhóm cơ, tự động ưu tiên gợi ý món ăn ngoài & đồ tiện lợi bù đúng phần calo/đạm còn thiếu sau bữa cơm nhà.
5. **Đánh giá đã ăn đủ chất chưa theo thời gian thực `[Người dùng chốt]`:** Tính tổng chất đã nạp hôm nay, chỉ rõ còn thiếu bao nhiêu kcal / đạm / carb / fat và gợi ý món bù nhanh 1 chạm `[Đề xuất thiết kế]`.
6. **Nhắc nhở & thúc đẩy động lực `[Người dùng chốt: dùng Google Lịch]`:** Tích hợp trực tiếp **Google Lịch** theo 2 cách — nút 1 chạm mở thẳng trang tạo sự kiện Google Lịch cho từng buổi tập và nút xuất file `.ics` nhập 1 lần cả tuần vào Google Lịch (tự đồng bộ chuông báo xuống ứng dụng Google Lịch trên iPhone), kèm thông báo trình duyệt khi mở trên máy tính, chuỗi kỷ luật (streak), theo dõi lộ trình 4 giai đoạn 1 năm và biểu đồ cân nặng.
7. **Dùng được cả máy tính & iPhone offline `[Người dùng chốt Phương án 1]`:** Hoạt động như Web App (PWA) cài ra màn hình chính Safari iPhone và chạy trực tiếp trên trình duyệt Windows; hỗ trợ Xuất/Nhập file sao lưu `.json` để chuyển dữ liệu giữa hai thiết bị.

### Ngoài phạm vi v1 (Non-Goals)
- Không có backend/server riêng, không đăng nhập tài khoản, không đồng bộ đám mây thời gian thực.
- Không tích hợp Bot Telegram hay push notification server chạy 24/7 từ xa.
- Không quét mã vạch, không nhận diện món ăn bằng camera/AI và không phụ thuộc API dinh dưỡng trả phí.
- Không mạng xã hội, không đa người dùng, không phát hành lên App Store.

### Phản mục tiêu (Anti-Goals)
- Bắt người dùng cân đo từng gram nguyên liệu mỗi bữa ăn (dễ nản sau vài ngày khi lịch học bận).
- Giao diện lỗi hoặc khó thao tác trên màn hình iPhone (chữ nhỏ, nút sát nhau, thanh điều hướng bị che bởi thanh vuốt Home của iOS).
- Lịch tập cứng nhắc khiến người dùng mất sạch động lực hoặc gãy chuỗi khi bước vào mùa thi/đồ án Bách Khoa.
- Dữ liệu món ăn kiểu phương Tây xa lạ thay vì cơm căng tin, trứng, ức gà, thịt nạc, sữa và món sinh viên Việt Nam.
- Áp đặt thực đơn tự nấu cứng nhắc (ví dụ bắt tự áp chảo ức gà mỗi tối) cho bữa ăn ở nhà khi gia đình nấu chung.
- Mất dữ liệu lịch sử tập luyện/ăn uống khi tải lại trình duyệt hoặc nhập phải file JSON lỗi làm sập ứng dụng.

---

## 3. Ràng buộc kỹ thuật & môi trường (Constraints)

- **Kiến trúc tĩnh thuần client-side:** Không cần backend, 0 đồng chi phí vận hành, hoạt động offline hoàn toàn sau lần tải đầu tiên thông qua Service Worker (PWA).
- **Ngôn ngữ hiển thị:** Giao diện 100% tiếng Việt; riêng tên bài tập ghi song ngữ `Tên tiếng Việt (Tên tiếng Anh phổ biến)` (ví dụ: `Đẩy ngực ngang (Bench Press)`).
- **Tương thích trình duyệt Desktop Windows (Chrome, Edge) & iOS Safari (kể cả chế độ Standalone PWA):**
  - Thiết lập `viewport-fit=cover` và dùng `env(safe-area-inset-bottom)` / `env(safe-area-inset-top)` để không bị tai thỏ/Dynamic Island hoặc thanh Home iOS che giao diện.
  - Web Audio API (âm báo hết giờ nghỉ) **chỉ khởi tạo/mở khóa sau tương tác người dùng đầu tiên** (ví dụ khi bấm tick hoàn thành set hoặc bấm bắt đầu timer) để âm thanh phát được trên iOS Safari.
  - **Tích hợp Google Lịch không cần backend/OAuth:**
    - **Deep link từng buổi:** sinh URL chuẩn `https://calendar.google.com/calendar/render?action=TEMPLATE` với đầy đủ `text`, `dates` (giờ địa phương `YYYYMMDDTHHMMSS/YYYYMMDDTHHMMSS`), `ctz=Asia/Ho_Chi_Minh`, `recur` (`RRULE:FREQ=WEEKLY;INTERVAL=1|2;BYDAY=...`) và `details` (danh sách bài tập + set/rep/nghỉ).
    - **File `.ics` nhập cả tuần (RFC 5545):** dùng giờ địa phương với `TZID=Asia/Ho_Chi_Minh` kèm khối `VTIMEZONE` chuẩn (UTC+7 cố định, không DST), `RRULE:FREQ=WEEKLY` (`INTERVAL=1` cho lịch cố định; `INTERVAL=2` cho lịch luân phiên A/B ở Giai đoạn 1), và `2` `VALARM` báo trước `30 phút` và `10 phút` để Google Lịch nhập chính xác giờ Việt Nam và đồng bộ xuống app Google Lịch trên iPhone.
  - Kiểm tra tính khả dụng của Browser `Notification` API trước khi hiển thị/gọi hàm; trên môi trường không hỗ trợ (như Safari iPhone hoặc khi bị chặn quyền), ẩn nút bật thông báo PC hoặc hiển thị hướng dẫn dùng Google Lịch.
- **Thư mục dự án:** `C:\Users\Windows\.gemini\antigravity\scratch\gym-companion`.

---

## 4. Các phương án đã cân nhắc & Lựa chọn (Approaches)

| Phương án | Mô tả ngắn | Đánh đổi | Trạng thái |
|---|---|---|---|
| **Phương án 1: Web App (PWA) + Tích hợp Google Lịch + Sao lưu JSON** | Chạy trên trình duyệt PC và đưa lên host tĩnh miễn phí (GitHub Pages/Vercel) để thêm ra màn hình chính iPhone. Nhắc giờ chuẩn qua **Google Lịch** (thêm 1 chạm từng buổi hoặc nhập file `.ics` cả tuần — tự đồng bộ xuống app Google Lịch trên iPhone) kèm thông báo trình duyệt trên PC. | Lưu dữ liệu cục bộ theo từng thiết bị (cần Xuất/Nhập file JSON khi chuyển qua lại giữa PC & iPhone) và cần xuất lại/cập nhật Google Lịch khi đổi khung giờ tuần (nên tạo lịch phụ `Tập Gym` trong Google Lịch để dễ cập nhật gọn). Đổi lại dựng nhanh, 0 đồng duy trì, không cần OAuth/server, offline tốt và dễ nâng cấp lên Phương án 2 sau. | **Đã chọn `[Người dùng chốt]`** |
| **Phương án 2: Web App đồng bộ Cloud (Supabase) + Bot Telegram** | Giao diện tương tự nhưng gắn cơ sở dữ liệu đám mây để đồng bộ PC ↔ iPhone tự động, cộng Bot Telegram tự nhắn tin nhắc tập/ăn đúng giờ. | Trải nghiệm đồng bộ và nhắc chủ động mượt nhất, nhưng phải cấu hình nhiều tài khoản dịch vụ ngoài, bot token và backend/cron chạy 24/7. | Loại ở v1 (có thể nâng cấp về sau) |
| **Phương án 3: Ứng dụng Desktop chỉ chạy trên Windows** | App cài riêng trên laptop Windows, bắn thông báo Windows Native khi đến giờ tập/ăn. | Tiện khi ngồi học trên laptop nhưng **không mang ra phòng gym hoặc căng tin trên iPhone** để xem set/rep, bấm giờ nghỉ hay ghi bữa ăn nhanh được. | Loại |

---

## 5. Thiết kế sản phẩm & chức năng chi tiết (Functional & UX Design)

### 5.1. Kiến trúc điều hướng & Giao diện `[Đề xuất thiết kế]`
- **4 tab chính:** `Hôm nay`, `Lịch & Tập`, `Ăn uống`, `Tiến độ`.
- **Responsive:**
  - Mobile (`< 768px`): thanh điều hướng đáy cố định (fixed bottom nav), mọi nút tương tác có vùng chạm tối thiểu `>= 44px`, có padding theo `env(safe-area-inset-bottom)`.
  - Desktop (`>= 768px`): sidebar trái cố định + khung nội dung chính giới hạn `max-w-5xl` căn giữa thoáng mắt.
- **Màu sắc & Chủ đề:** Mặc định giao diện tối hiện đại (Dark slate), nhấn **xanh ngọc** cho hoàn thành / đạt mục tiêu và **vàng cam** cho cảnh báo thiếu chất / cần chú ý; có nút chuyển **Sáng / Tối** trong phần Cài đặt ở tab `Tiến độ`.

Phác thảo bố cục màn hình `Hôm nay`:
```text
+----------------------------------------------------------+
| [Hôm nay]   [Lịch & Tập]   [Ăn uống]   [Tiến độ]         |
+----------------------------------------------------------+
| HÔM NAY • Thứ 2 (17:00 – 18:00)        Chuỗi: 3 tuần     |
| Giai đoạn 1 (Tuần 1/52) • Buổi tuần: 0/3                 |
|                                                          |
| [BUỔI TẬP HÔM NAY]                                       |
| Full Body A • Toàn thân (5 bài • ~55 phút)  [Bắt đầu tập]|
|                                                          |
| [DINH DƯỠNG HÔM NAY] — Trạng thái: Chưa đủ chất          |
| Calo: 1.850 / 2.480 kcal   | Đạm: 78 / 105 g             |
| Carb:  255 / 360 g         | Béo: 58 / 69 g              |
| -> Thiếu ~630 kcal, ~27 g đạm                            |
|    Bù nhanh: [+ 100g ức gà] [+ 2 trứng luộc] [+ 1 sữa]   |
|                                                          |
| [PHỤC HỒI] Nước: 1.500 / 2.750 ml [+250ml] | Ngủ: 7.5 h  |
+----------------------------------------------------------+
```

### 5.2. Hồ sơ mặc định & Công thức tính dinh dưỡng
- **Khởi tạo mặc định lần đầu:**
  - Hồ sơ: Nam, sinh năm `2007` (tuổi tính động theo năm hiện tại từ `birthYear`, mặc định `19` tuổi năm 2026), cao `164 cm`, nặng `55 kg`, phong cách ăn `Cơm nhà (người thân nấu) + Ăn ngoài tự chọn`, ngày bắt đầu lộ trình 1 năm là ngày người dùng mở ứng dụng lần đầu.
  - Người dùng có thể chỉnh sửa mọi thông số bất kỳ lúc nào trong tab `Tiến độ` (Cài đặt hồ sơ).
- **Công thức tính Calo `[Đề xuất thiết kế]`:**
  - **Mifflin-St Jeor (nam):**
    $$\text{BMR} = 10 \times \text{weightKg} + 6.25 \times \text{heightCm} - 5 \times \text{age} + 5$$
  - **Hệ số vận động theo số buổi tập/tuần:**
    - `2` buổi/tuần: `1.42`
    - `3` buổi/tuần: `1.50`
    - `4` buổi/tuần: `1.55`
    - `5` buổi/tuần: `1.62`
  - **TDEE:** $\text{TDEE} = \text{BMR} \times \text{activityFactor}$
  - **Điều chỉnh theo mục tiêu giai đoạn:**
    - Tăng cơ sạch (`Lean Bulk`): `+250 kcal`
    - Duy trì (`Maintain`): `0 kcal`
    - Siết nhẹ (`Mini-Cut`): `-250 kcal`
  - Làm tròn `targetCalories` đến bội số `10 kcal` gần nhất.
- **Công thức tính Macro ngày `[Đề xuất thiết kế]`:**
  - **Đạm (Protein):** `round(1.9 × weightKg)` gram (`4 kcal/g`).
  - **Chất béo (Fat):** `round((targetCalories × 0.25) / 9)` gram (`9 kcal/g`).
  - **Tinh bột (Carbs):** `round((targetCalories - protein×4 - fat×9) / 4)` gram (`4 kcal/g`, không âm).
  - **Giá trị khởi điểm tham chiếu** (nam 19 tuổi, 164 cm, 55 kg, 3 buổi/tuần, Lean Bulk):
    - `BMR` ≈ `1.485 kcal` → `TDEE` ≈ `2.227,5 kcal` → `+250` = `2.477,5` → làm tròn **`2.480 kcal`**.
    - Đạm: `1.9 × 55 = 104.5` → **`105 g`** (`420 kcal`).
    - Béo: `2.480 × 0.25 / 9 = 68.9` → **`69 g`** (`621 kcal`).
    - Tinh bột: `(2.480 - 420 - 621) / 4 = 359.75` → **`360 g`**.
- **Ghi đè thủ công `[Đề xuất thiết kế]`:** Cho phép người dùng bật tùy chọn nhập tay mục tiêu `kcal / P / C / F` nếu muốn tự tinh chỉnh ngoài công thức.

### 5.3. Lộ trình 1 năm (4 giai đoạn) & Chế độ Tuần thi `[Đề xuất thiết kế]`
Được xây dựng khớp với lộ trình 1 năm đã thống nhất với người dùng:

1. **Giai đoạn 1 (Tuần 1–4 — Tháng 1): Tái khởi động & Trí nhớ cơ bắp**
   - Lịch mặc định: `Full Body` **3 buổi/tuần** (luân phiên `Buổi A` / `Buổi B`, ví dụ Tuần 1: A–B–A; Tuần 2: B–A–B).
   - Quy chuẩn: `3 set × 8–12 rep`, nghỉ `60–90 giây`, ghi chú tập ở mức `60–70%` sức cũ để chuẩn kỹ thuật và đánh thức khớp.
   - Mục tiêu dinh dưỡng mặc định: `Lean Bulk`.
2. **Giai đoạn 2 (Tuần 5–16 — Tháng 2–4): Xây nền sức mạnh & cơ bắp**
   - Lịch mặc định: `Upper / Lower` **4 buổi/tuần** (`Upper A`, `Lower A`, `Upper B`, `Lower B`).
   - Quy chuẩn: bài đa khớp `3–4 set × 6–10 rep`, nghỉ `90–120 giây`; bài cô lập `3 set × 10–15 rep`, nghỉ `60 giây`.
   - Mục tiêu dinh dưỡng mặc định: `Lean Bulk`.
3. **Giai đoạn 3 (Tuần 17–36 — Tháng 5–9): Tối ưu tăng cơ (Hypertrophy)**
   - Lịch mặc định: `4 buổi/tuần` (`Upper / Lower`) hoặc nâng lên `5 buổi/tuần` (`Upper / Lower` + `Push–Pull–Legs`) khi rảnh (ví dụ kỳ nghỉ hè).
   - Tự động hiển thị nhắc **Tuần Deload** (giảm `30–40%` khối lượng/tạ) sau mỗi `6–8 tuần` tập liên tục.
   - Mục tiêu dinh dưỡng mặc định: `Lean Bulk`.
4. **Giai đoạn 4 (Tuần 37–52 — Tháng 10–12): Hoàn thiện vóc dáng**
   - Lịch mặc định `[Đề xuất thiết kế]`: `4 buổi/tuần` (`Upper / Lower`, có thể đổi `2–5` buổi tùy lịch học).
   - Cho người dùng chủ động chọn tiếp tục `Lean Bulk` chậm hoặc chuyển `Mini-Cut` 6–8 tuần (`-250 kcal`, giữ nguyên đạm cao và mức tạ chính để bảo toàn cơ).
5. **Quy tắc chuyển giai đoạn & ánh xạ lịch theo số buổi `[Đề xuất thiết kế]`:**
   - **Chuyển giai đoạn có xác nhận (không tự ghi đè lịch):** `Tuần X / 52` luôn tính động từ `startDate`. Khi bước sang mốc tuần `5`, `17` hoặc `37`, app **không** tự ý đổi khung giờ hay số buổi đã tùy chỉnh mà hiện băng rôn gợi ý chuyển giai đoạn (`[Chuyển ngay]` / `[Để sau]`). Người dùng cũng có thể chuyển giai đoạn thủ công bất cứ lúc nào trong tab `Tiến độ`.
   - **Ánh xạ cấu trúc bài khi `sessionsPerWeek` khác mặc định của giai đoạn:** dùng khuôn chia cố định theo số buổi (`2` buổi → `Full Body rút gọn`; `3` buổi → `Full Body A/B luân phiên`; `4` buổi → `Upper / Lower`; `5` buổi → `Upper / Lower + Push–Pull–Legs`), đồng thời giữ nguyên quy chuẩn rep / thời gian nghỉ / ghi chú cường độ của giai đoạn đang chọn.
6. **Chế độ Tuần thi / Đồ án Bách Khoa (2 buổi/tuần):**
   - Công tắc bật/tắt nhanh ngay tại tab `Lịch & Tập`.
   - Tạm chuyển lịch tuần hiện tại sang `2 buổi Full Body rút gọn` (~`40 phút/buổi`, giữ các bài đa khớp cốt lõi) và cập nhật hệ số vận động tạm thời sang mức 2 buổi mà **không làm mất** cấu hình giai đoạn gốc; khi tắt công tắc sẽ trả về lịch cũ ngay.

### 5.4. Chi tiết 4 màn hình chức năng

#### Tab 1 — `Hôm nay`
- Thanh tóm tắt đầu trang: ngày hiện tại, tên giai đoạn & `Tuần X / 52`, số buổi hoàn thành trong tuần (ví dụ `2/3`), **chuỗi kỷ luật** (gồm *weekly streak* — số tuần liên tiếp đạt mục tiêu buổi tập, và *daily check-in streak* — số ngày liên tiếp có ghi nhận ăn uống/tập luyện).
- **Thẻ buổi tập hôm nay:**
  - Nếu là ngày tập: tên buổi, nhóm cơ chính, khung giờ (`HH:mm – HH:mm`), số bài, thời lượng ước tính và nút `Bắt đầu tập` (chuyển thẳng sang Workout Runner của buổi đó; nếu đã tập xong trong ngày thì hiện dấu đã hoàn thành + nút xem lại).
  - Nếu là ngày nghỉ: thẻ phục hồi kèm checklist gợi ý (ngủ 7–8h, uống đủ nước, giãn cơ / đi bộ nhẹ).
- **Thẻ đánh giá dinh dưỡng hôm nay:**
  - 4 thanh tiến độ: `Calo`, `Đạm (Protein)`, `Tinh bột (Carbs)`, `Chất béo (Fat)`.
  - Kết luận rõ ràng **4 trạng thái** (xử lý đủ cả tình huống ăn cơm nhiều nhưng thiếu thịt) `[Đề xuất thiết kế]`:
    - **`Chưa đủ chất`**: calo `< 90%` mục tiêu (kể cả khi đạm cũng `< 90%`); hiển thị số lượng cụ thể còn thiếu (`kcal`, `g` đạm/carb/fat) và hiện `2–3` nút **"+ Thêm nhanh món bù"** ưu tiên **món ăn ngoài dễ gọi và đồ tiện lợi giàu đạm** (vì bữa cơm nhà không tự chọn món được, phần bù chất tập trung vào bữa ngoài/bữa phụ).
    - **`Đủ chất / Đạt mục tiêu`**: calo trong khoảng `90%–112%` mục tiêu **và** đạm `>= 90%` mục tiêu.
    - **`Đủ / Dư calo nhưng thiếu đạm`**: calo `>= 90%` mục tiêu (kể cả `> 112%`) **nhưng** đạm `< 90%`; hiển thị rõ lượng đạm còn thiếu và chỉ gợi ý `2–3` món **giàu đạm, ít calo** (tỷ lệ `g đạm / 100 kcal` cao như ức gà, trứng luộc, Whey, sữa ít đường) để không đẩy calo vượt quá cao.
    - **`Vượt nhẹ mục tiêu`**: calo `> 112%` mục tiêu **và** đạm `>= 90%`; hiển thị thông báo nhẹ nhàng, mang tính điều chỉnh (không dùng ngôn từ gây áp lực).
- **Bộ ghi nhanh thói quen phục hồi `[Đề xuất thiết kế]`:**
  - **Nước uống:** mỗi lần chạm `+250 ml` (có nút `-250 ml` nếu bấm nhầm) hướng tới mục tiêu mặc định `2.750 ml` (hoặc tùy chỉnh trong Cài đặt).
  - **Giấc ngủ hôm qua:** chọn/nhập số giờ ngủ; nếu `< 6 tiếng`, hiển thị lời nhắc nhẹ nên giảm nhẹ tạ hoặc dời lịch tập sang hôm sau.

#### Tab 2 — `Lịch & Tập`
- **Bộ xếp lịch tuần `[Người dùng chốt]`:**
  - Chọn số buổi/tuần (`2`, `3`, `4`, `5`) hoặc bật/tắt `Chế độ Tuần thi (2 buổi)`.
  - Thuật toán tự chia đều ngày tập xen kẽ ngày nghỉ:
    - `2 buổi`: `Thứ 2, Thứ 5`
    - `3 buổi`: `Thứ 2, Thứ 4, Thứ 6`
    - `4 buổi`: `Thứ 2, Thứ 3, Thứ 5, Thứ 6`
    - `5 buổi`: `Thứ 2, Thứ 3, Thứ 4, Thứ 6, Thứ 7`
  - Người dùng vẫn có thể **kéo/đổi tự do** từng buổi sang bất kỳ thứ nào (`T2–CN`) và chỉnh **giờ bắt đầu → giờ kết thúc (`HH:mm – HH:mm`)** riêng cho từng buổi, kèm nút `"Áp dụng khung giờ này cho tất cả các buổi"` (mặc định `17:00 – 18:00`).
- **Khu vực Nhắc nhở đi tập qua Google Lịch `[Người dùng chốt]`:**
  - **Nhập cả tuần vào Google Lịch 1 lần (Khuyên dùng cho PC → tự đồng bộ iPhone):** nút **`Tải file lịch cho Google Lịch (.ics)`** (chứa đủ lịch lặp hàng tuần theo thứ & khung giờ, `2` báo thức trước `30 phút` và `10 phút`, cùng danh sách bài tập trong `DESCRIPTION`; lịch 3 buổi `Full Body A/B` luân phiên tự xuất thành cặp sự kiện `INTERVAL=2` neo theo Tuần A/B hiện tại để ghi chú bài tập luôn khớp) đặt ngay cạnh nút **`Mở trang Nhập Google Lịch`** (`https://calendar.google.com/calendar/u/0/r/settings/export`) kèm gợi ý tạo lịch phụ tên `Tập Gym` trong Google Lịch để dễ quản lý tách biệt khỏi lịch học Bách Khoa.
  - **Thêm nhanh từng buổi vào Google Lịch (1 chạm trên cả iPhone & PC):** mỗi thẻ buổi tập trong lịch tuần có nút **`+ Google Lịch`** mở thẳng Google Lịch điền sẵn tên buổi, khung giờ Việt Nam (`Asia/Ho_Chi_Minh`), quy tắc lặp tuần (`RRULE`) và danh sách bài tập (riêng buổi thuộc lịch `Full Body A/B` luân phiên cho chọn mở nhanh `Tuần A` và `Tuần B` với `INTERVAL=2`); người dùng chỉ cần bấm **Lưu**.
  - **Bật nhắc nhở trình duyệt (PC):** kiểm tra hỗ trợ `Notification` API; khi được cấp quyền và tab đang mở trên máy tính, tự nhắc trước giờ tập (`30 phút` và `10 phút`). Nếu trình duyệt không hỗ trợ (ví dụ iOS Safari), hiện hướng dẫn ngắn dùng Google Lịch.
- **Màn hình tập luyện (Workout Runner) `[Người dùng chốt gợi ý bài/set/rep/nghỉ; Đề xuất timer & đổi bài]`:**
  - **Checklist khởi động 5–10 phút** (có thể thu gọn/mở rộng).
  - **Thẻ từng bài tập:** tên song ngữ (`Tiếng Việt (English)`), nhóm cơ chính, mục tiêu `Set × Rep`, thời gian nghỉ (`giây`), ghi chú kỹ thuật ngắn, mức tạ/rep của **buổi trước gần nhất** (nếu đã có lịch sử) để hỗ trợ tăng tải dần.
  - **Đổi bài tương đương:** nút đổi nhanh bài tập nếu máy tại phòng gym đang bận (ví dụ `Squat tạ đòn ↔ Goblet Squat ↔ Leg Press`).
  - **Bảng từng set:** ô nhập mức tạ (`kg`), ô nhập `rep` thực tế, nút tick hoàn thành set. Khi bấm tick hoàn thành:
    - Tự động mở & chạy **đồng hồ đếm ngược thời gian nghỉ** ghim dưới màn hình theo đúng `restSeconds` của bài.
    - Nút điều khiển nhanh: `-15s`, `+15s`, `Tạm dừng / Tiếp tục`, `Bỏ qua`.
    - Phát tiếng bíp nhẹ bằng Web Audio API (và rung nhẹ `navigator.vibrate` nếu thiết bị hỗ trợ) khi đếm về `00:00`.
  - Nút **`Hoàn thành buổi tập`**: lưu buổi tập vào lịch sử, tính tổng volume (`kg × rep`), đánh dấu kỷ lục cá nhân mới (PR) nếu có và cập nhật chuỗi kỷ luật tuần.

#### Tab 3 — `Ăn uống`
- **Thanh tổng hợp dinh dưỡng hôm nay ghim trên đầu (sticky):** Calo, Đạm, Carb, Fat + nhãn trạng thái đủ/thiếu chất và thanh chuyển nhanh ngày (`< Hôm nay >`) để xem lại, sửa hoặc xóa món các ngày trước.
- **Bộ lọc phong cách ngày `[Người dùng chốt: cơm nhà người thân nấu + ăn ngoài thoải mái]`:** `Cơm nhà + Ăn ngoài (Mặc định)` | `Ăn ngoài cả ngày` (ngày học full ca ở trường) | `Đồ tiện lợi / Bù nhanh`.
- **4 khung bữa trong ngày (`Sáng`, `Trưa`, `Phụ / Trước tập`, `Tối`) — mỗi bữa chọn linh hoạt 1 trong 2 kiểu:**
  1. **`Ăn ngoài (Gợi ý món nên gọi)`:** Hiện `2–3` phương án món ăn ngoài / căng tin sinh viên hỗ trợ tăng cơ, tự động ưu tiên đẩy lên đầu các món **bù đúng nhóm chất đang thiếu trong ngày** (ví dụ nếu bữa cơm nhà thiên về tinh bột và ít đạm thì tự ưu tiên món ăn ngoài giàu đạm như cơm gà xé thêm thịt, cơm tấm sườn trứng, phở bò tái nạm, bún bò nhiều thịt…); có nút 1 chạm `"Đã ăn bữa này"` và hệ số khẩu phần `0.5x | 1x | 1.5x`.
  2. **`Cơm nhà (Ghi nhanh mâm gia đình)` `[Đề xuất thiết kế theo thực tế người dùng]`:** Bộ ghép nhanh 3 chạm dành cho bữa người thân nấu: chọn **số chén cơm** (`1 / 1.5 / 2 / 2.5` chén) + chọn **1–2 món mặn có trên mâm hôm nay** (thịt kho/rang, thịt luộc, cá kho/chiên, gà kho/luộc, trứng chiên/luộc, đậu hũ sốt cà/nhồi thịt, bò xào…) với mức ước lượng **`Ít (0.7x) / Vừa (1.0x) / Nhiều (1.4x)`** + tùy chọn **canh/rau** → bấm `"Ghi bữa cơm nhà"` là tự cộng calo/P/C/F và cập nhật ngay gợi ý món bù cho bữa ăn ngoài / bữa phụ còn lại.
- **Mục Thực phẩm hỗ trợ phát triển nhóm cơ `[Người dùng chốt]`:**
  - Lọc theo vai trò sinh học: `Đạm xây cơ`, `Tinh bột nạp năng lượng`, `Chất béo tốt & Phục hồi`.
  - Lọc theo bối cảnh: `Món ăn ngoài dễ gọi`, `Đồ tiện lợi / Bổ sung nhanh`, `Món cơm nhà quen thuộc`.
  - Mỗi thẻ thực phẩm ghi rõ: vai trò đối với cơ bắp, **đơn vị định lượng đời thường** (`1 chén cơm`, `1 quả trứng gà`, `100 g ức gà`, `1 phần cơm sườn`, `1 hộp sữa 180 ml`, `1 muỗng Whey`…), chỉ số `kcal / P / C / F` và nút **`+ Thêm vào hôm nay`**.
- **Form `"Thêm món tùy chỉnh"`:** nhập tên món, đơn vị, kcal/P/C/F, vai trò và bối cảnh; có tùy chọn lưu vào danh sách *"Món của riêng tôi"* để tái sử dụng nhanh ở các ngày sau.
- **Nhật ký bữa ăn trong ngày:** nhóm theo 4 bữa (`Sáng`, `Trưa`, `Phụ / Trước tập`, `Tối`), cho phép tăng/giảm hệ số khẩu phần hoặc xóa từng món.

#### Tab 4 — `Tiến độ`
- **Lộ trình 4 giai đoạn trong 52 tuần:** hiển thị tiến trình hiện tại, cho phép chuyển giai đoạn chủ động và chuyển mục tiêu `Lean Bulk / Maintain / Mini-Cut`; hiện cảnh báo **Tuần Deload** khi đến chu kỳ 6–8 tuần tập liên tục ở Giai đoạn 3 (hoặc nhắc sau 8 tuần nếu người dùng muốn).
- **Theo dõi cân nặng `[Đề xuất thiết kế]`:** form nhập cân nặng buổi sáng theo ngày + **biểu đồ đường SVG nhẹ** so sánh đường cân nặng thực tế với **đường mục tiêu tuyến tính 52 tuần** từ `startWeightKg` (`55 kg`) đến `targetWeightKg` (mặc định **`63 kg`**, chỉnh sửa được trong Cài đặt hồ sơ; kèm ghi chú tốc độ tăng thực tế có thể dao động theo trao đổi chất và nếu chuyển `Mini-Cut` ở Giai đoạn 4). Khi thêm/sửa mốc cân nặng **mới nhất theo ngày**, app tự cập nhật `profile.currentWeightKg` và tính lại nhu cầu calo/đạm (nếu không bật ghi đè thủ công); khi xóa mốc mới nhất thì lùi về mốc gần nhất trước đó.
- **Lịch sử buổi tập & Kỷ lục (PR):** danh sách buổi đã tập, tổng số buổi, tổng volume và mức tạ kỷ lục của các bài tập chính.
- **Cài đặt hồ sơ & Giao diện:** chỉnh năm sinh, chiều cao, cân nặng hiện tại, ngày bắt đầu lộ trình, mục tiêu nước uống, ghi đè calo/macro thủ công, khung giờ tập mặc định và chuyển giao diện **Sáng / Tối**.
- **Sao lưu & Chuyển máy (PC ↔ iPhone):**
  - **Xuất dữ liệu (`.json`)**: tải toàn bộ trạng thái ứng dụng có `schemaVersion`.
  - **Nhập dữ liệu (`.json`)**: đọc file, kiểm tra/xác thực cấu trúc hợp lệ trước khi ghi đè; nếu hợp lệ thì hiện hộp thoại xác nhận trước khi áp dụng; nếu lỗi/hỏng thì báo lỗi rõ ràng và **giữ nguyên dữ liệu hiện tại**.
  - **Khôi phục dữ liệu mặc định**: có xác nhận hai bước để tránh bấm nhầm.
- **Hướng dẫn nhanh 3 bước:**
  1. Cách cài web app ra màn hình chính iPhone (Safari → Chia sẻ → Thêm vào màn hình chính).
  2. Cách đưa lịch tập vào **Google Lịch** (bấm `+ Google Lịch` từng buổi hoặc nhập file `.ics` 1 lần vào lịch phụ `Tập Gym` trên web Google Lịch để tự đồng bộ chuông báo sang app Google Lịch trên iPhone).
  3. Cách chuyển dữ liệu nhanh qua lại giữa laptop Windows và iPhone bằng file `.json`.

---

## 6. Kiến trúc kỹ thuật & Dữ liệu (Technical Architecture)

### 6.1. Công nghệ `[Đề xuất thiết kế]`
- **Frontend:** React + TypeScript + Vite
- **Giao diện & Icon:** Tailwind CSS + `lucide-react`
- **PWA / Offline:** `vite-plugin-pwa` (sinh Web App Manifest + Service Worker cache tĩnh để chạy offline trên máy tính và iPhone)
- **Kiểm thử tự động:** Vitest (cho toàn bộ module logic thuần)

### 6.2. Lưu trữ dữ liệu (`localStorage`)
- Lưu dưới **1 key duy nhất có phiên bản:** `bk_gym_companion_v1` với `schemaVersion: 1`.
- Cấu trúc các nhánh chính trong root state:
  - `profile`: năm sinh, chiều cao, cân nặng khởi điểm (`startWeightKg`), cân nặng hiện tại (`currentWeightKg`), **cân nặng mục tiêu (`targetWeightKg`, mặc định `63 kg`)**, ngày bắt đầu lộ trình (`startDate`), phong cách ăn mặc định, mục tiêu giai đoạn, ghi đè macro tùy chọn, mục tiêu nước uống.
  - `schedule`: giai đoạn hiện tại (`1..4`), `dismissedPhasePromptForPhase` (ghi nhận đã bấm `"Để sau"` khi sang mốc tuần mới), công tắc `examWeekMode`, số buổi/tuần gốc (`sessionsPerWeek`), danh sách slot tập trong tuần (thứ, ID buổi tập, giờ bắt đầu, giờ kết thúc), chỉ số tuần/lịch luân phiên, **`weeklyTargetsByWeek`** (bản chụp mục tiêu số buổi/tuần theo từng khóa tuần ISO thứ Hai `YYYY-MM-DD` để việc bật/tắt Chế độ Tuần thi hoặc chuyển giai đoạn không làm mất chuỗi `weeklyStreak` của các tuần trước).
  - `workoutHistory`: mảng các buổi tập đã hoàn thành (ngày, ID buổi, tên buổi, thời lượng, danh sách bài + các set kg/rep đã tick, tổng volume).
  - `nutritionLogsByDate`: bản ghi theo khóa `YYYY-MM-DD`, chứa danh sách món đã ăn (tham chiếu món gốc hoặc bản chụp thông số macro tại thời điểm ghi, bữa ăn, hệ số khẩu phần `multiplier`).
  - `customFoods`: các món tự tạo của người dùng.
  - `weightLogs`: mảng `{ date: 'YYYY-MM-DD', weightKg: number }`.
  - `dailyHabitsByDate`: bản ghi theo `YYYY-MM-DD` gồm lượng nước (`waterMl`) và số giờ ngủ (`sleepHours`).
  - `uiPreferences`: theme (`dark | light`), trạng thái bật nhắc trình duyệt PC, tùy chọn hiển thị.

### 6.3. Các module logic thuần bắt buộc tách riêng & viết Unit Test
1. **`nutritionCalculator`**:
   - Tính `BMR`, `TDEE`, mục tiêu `kcal / P / C / F` theo tuổi, cân nặng, chiều cao, số buổi/tuần, mục tiêu giai đoạn (và áp dụng ghi đè thủ công nếu bật).
   - Cộng tổng dinh dưỡng ngày theo danh sách log & hệ số khẩu phần.
   - Chấm trạng thái đủ/thiếu chất theo **4 trạng thái ưu tiên** (`Chưa đủ chất` / `Đủ / Dư calo nhưng thiếu đạm` / `Đủ chất` / `Vượt nhẹ`) và trả về chênh lệch thiếu/dư.
   - Chọn `2–3` món bù nhanh & xếp hạng gợi ý bữa ăn ngoài phù hợp nhất: lọc từ nhóm `Món ăn ngoài dễ gọi` và `Đồ tiện lợi / Bổ sung nhanh`; nếu đang ở trạng thái `Đủ / Dư calo nhưng thiếu đạm` thì **ưu tiên tuyệt đối món có tỷ lệ đạm/calo cao nhất** để tránh đẩy calo vượt xa mục tiêu.
   - Hàm `composeHomeMeal`: ghép nhanh bữa cơm nhà từ số chén cơm + danh sách món mặn (nhân hệ số kích cỡ `small: 0.7`, `medium: 1.0`, `large: 1.4`) + canh/rau để trả về bản ghi bữa ăn với tổng calo/P/C/F.
2. **`scheduleEngine`**:
   - Chia đều `2`, `3`, `4`, `5` buổi tập/tuần sang các thứ mặc định và ánh xạ sang đúng khuôn bài tập theo số buổi (`2`→Full Body rút gọn, `3`→Full Body A/B, `4`→Upper/Lower, `5`→Upper/Lower + PPL) kết hợp quy chuẩn rep/nghỉ của giai đoạn hiện tại.
   - Xử lý bật/tắt `examWeekMode` mà vẫn bảo toàn cấu hình gốc của giai đoạn hiện tại; phát hiện mốc gợi ý chuyển giai đoạn (`Tuần 5 / 17 / 37`) mà không tự ghi đè lịch đang dùng.
   - Ánh xạ đúng buổi tập cho từng ngày (bao gồm luân phiên A/B cho Full Body 3 buổi và cảnh báo tuần Deload theo chu kỳ).
   - Tính `weeklyStreak` (dựa trên bản chụp `weeklyTargetsByWeek`; tuần hiện tại cập nhật theo chế độ đang bật, các tuần quá khứ giữ nguyên mục tiêu đã chụp, và **tuần đầu tiên không trọn tuần** bắt đầu sau Thứ 4 được miễn làm gãy chuỗi nếu chưa đủ buổi) và `dailyCheckInStreak` chính xác theo ngày địa phương (`YYYY-MM-DD`).
3. **`calendarExporter`**:
   - `generateWeeklyIcs(...)`: sinh chuỗi `.ics` tuân thủ **RFC 5545** với `BEGIN:VTIMEZONE` / `TZID=Asia/Ho_Chi_Minh` (UTC+7 cố định), `RRULE:FREQ=WEEKLY` (`INTERVAL=1` cho lịch cố định; `INTERVAL=2` tạo cặp sự kiện Tuần A / Tuần B neo đúng tuần hiện tại cho lịch `Full Body A/B` 3 buổi), `2` block `VALARM` (`-PT30M` và `-PT10M`), dòng kết thúc `\r\n`, và hàm escape ký tự đặc biệt (`,`, `;`, `\`, `\n`) cho `SUMMARY` / `DESCRIPTION`.
   - `buildGoogleCalendarEventUrl(...)`: sinh URL `https://calendar.google.com/calendar/render?action=TEMPLATE...` mã hóa chuẩn query params (`text`, `dates` theo giờ địa phương `YYYYMMDDTHHMMSS/YYYYMMDDTHHMMSS`, `ctz=Asia/Ho_Chi_Minh`, `recur`, `details`) để mở thẳng trang tạo sự kiện lặp trên Google Lịch.
4. **`storage`**:
   - Đọc/ghi `localStorage` an toàn (bắt lỗi `JSON.parse`, lỗi quota hoặc dữ liệu thiếu trường mà không làm trắng màn hình).
   - Hàm `exportBackup` & `validateAndParseBackup` kiểm tra `schemaVersion`, kiểu dữ liệu cơ bản của mọi nhánh trước khi cho phép nhập đè.

---

## 7. Phần để lại cho người triển khai (Left to Builder)

Các chi tiết sau được để mở cho kỹ sư triển khai tự quyết theo tiêu chuẩn gọn gàng, dễ bảo trì:
- Cấu trúc thư mục con cụ thể trong `src/` (ví dụ `components/`, `data/`, `lib/`, `hooks/`).
- Cách chia nhỏ component React và quản lý state (React Context / hooks cục bộ).
- Chi tiết class Tailwind CSS, hiệu ứng chuyển cảnh nhẹ và bộ icon `lucide-react`.
- Cách dựng biểu đồ đường SVG cân nặng (không cần cài thư viện biểu đồ nặng nếu SVG thuần đáp ứng gọn).
- Tham số tần số/thời lượng tiếng bíp Web Audio API và xử lý fallback khi bị tắt tiếng.
- Bộ dữ liệu seed chi tiết: khoảng `40–45` thực phẩm Việt Nam gồm:
  - `12–15` món mặn & canh **cơm nhà Việt Nam** quen thuộc (dùng cho bộ Ghi nhanh mâm cơm nhà cỡ `Ít / Vừa / Nhiều`).
  - `18–20` **món ăn ngoài / căng tin sinh viên** hỗ trợ tăng cơ.
  - `10` **đồ tiện lợi / bữa phụ tăng cơ** (trứng luộc, sữa tươi/đậu nành, chuối, bánh mì, yến mạch, bơ đậu phộng, Whey…).
  - Kèm thư viện gợi ý 4 bữa & danh sách bài tập/bài thay thế cho cả 4 giai đoạn & chế độ Tuần thi (đảm bảo số liệu dinh dưỡng hợp lý theo chuẩn thực phẩm Việt Nam).
- Bộ icon PWA (`192×192`, `512×512`, `apple-touch-icon` `180×180`) tạo sẵn gọn nhẹ.
- Cấu hình triển khai tĩnh (đảm bảo chạy tốt trên cả `localhost` lẫn subpath khi đưa lên GitHub Pages hoặc root trên Vercel).
