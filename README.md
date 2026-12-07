# Cinema Management Database

An Oracle-backed cinema platform for discovering films, browsing showtimes, selecting seats, and managing bookings.

## English

### Overview

This university project combines a cinema discovery and booking website with staff tools for managing films and screenings. The interface is Arabic and RTL. The movie-data switch can request TMDB content in Arabic or English.

Oracle is the source of truth for the local movie catalogue, cinemas, halls, showtimes, seats, customers, employees, and bookings. TMDB supplies localized film artwork, descriptions, and trailers for matching local titles. MDBList supplies external source ratings. External API results do not add films to the Oracle catalogue.

### Key Features

- Browse and filter the films stored in Oracle.
- View localized TMDB posters, backdrops, descriptions, and trailers, plus MDBList ratings.
- Compare cinema showtimes and ticket prices, view seat availability, book a seat, and cancel eligible bookings.
- Let employees add films and schedule screenings with a cinema, hall, date range, time, and ticket price.
- Keep customer bookings, seat availability, and cinema data in Oracle.

### Database Design

The application uses a relational Oracle database. Each main concept is represented by its own table: `Cinemas`, `Employees`, `Cinema_Halls`, `Hall_Seats`, `Movies`, `Customers`, `Showtimes`, and `Bookings`. Primary keys identify records, and foreign keys connect records that belong together. Oracle remains the authoritative source for the local catalogue and all booking operations; TMDB and MDBList are used only to enrich the display with external movie information and ratings.

### ER Diagram

The conceptual model is documented with a Chen-style Entity–Relationship Diagram. Rectangles represent entities, diamonds represent relationships, and ovals represent attributes. Underlined attributes are primary keys; relationship labels show cardinality.

![Cinema Management Database Chen ER Diagram](ER%20Digram/cinema-management-chen-er-diagram.png)

### Table Relationships

- One cinema can have many employees and many halls; each employee and hall belongs to one cinema.
- One hall can contain many seats and host many showtimes; each seat and showtime belongs to one hall.
- One movie can have many showtimes; each showtime is for one movie in one hall at a scheduled date and time.
- One customer can make many bookings, and one showtime can have many bookings. Each booking refers to one seat in the hall used by that showtime.
- The seat and showtime relationships are constrained together so a booking cannot use a seat from a different hall. A unique rule allows only one active booking for a seat in a particular showtime. Cancelled bookings remain in the table as history and release the seat.

### Normalization Process

The schema follows relational normalization principles to reduce duplicated facts and update anomalies:

1. **First Normal Form (1NF):** each row represents one record and each column stores a single value. Seats and showtimes are stored as rows rather than as lists inside a cinema or movie record.
2. **Second Normal Form (2NF):** non-key attributes describe the record identified by that table's primary key. The design uses record identifiers such as `Cinema_ID`, `Movie_ID`, and `Showtime_ID` to keep each entity's attributes together.
3. **Third Normal Form (3NF):** details are stored with the entity they describe and related through keys. For example, a cinema name is stored in `Cinemas`, while an employee refers to the cinema through `Cinema_ID`.

Two booking fields are intentionally retained for operational integrity: `Bookings.Ticket_Price` records the price charged at booking time, and `Bookings.Hall_ID` participates in a composite foreign-key rule that ensures the selected seat belongs to the showtime's hall. This preserves booking history and prevents invalid seat assignments.

### SQL Queries

The browser sends requests to the Node.js API; it does not connect to Oracle directly. The server uses the `oracledb` driver and `connection.execute()` to run SQL. 

```sql
SELECT * FROM Movies;
SELECT * FROM Cinemas;
SELECT * FROM Showtimes;

SELECT Movie_Name AS Film_Title FROM Movies;
SELECT Cinema_Name AS Cinema, City AS City_Name FROM Cinemas;
SELECT Showtime_ID AS Screening_Number, Ticket_Price AS Ticket_Cost FROM Showtimes;
```


### Technology

- Node.js HTTP server and browser-native HTML, CSS, and JavaScript.
- Oracle Database through the `oracledb` Node.js driver.
- TMDB for film metadata and MDBList for external ratings.

### Requirements

- Node.js 20 or newer and npm.
- An Oracle database that the computer running the app can reach, with the project's base tables and a user permitted to read and write them.
- TMDB credentials and an MDBList API key for external film details and ratings. The website can start without these keys, but the corresponding API features will be unavailable.
- Oracle connection settings for database-backed catalogue, showtime, seat, booking, and employee features.

### Run locally on Windows

Open PowerShell in the repository folder and run:

```powershell
npm install
Copy-Item .env.example .env
notepad .env
npm start
```

In `.env`, set the values for your own accounts and database. Do not commit this file.

| Variable | Purpose |
| --- | --- |
| `PORT` | Web server port; defaults to `3000`. |
| `TMDB_API_KEY` or `TMDB_READ_ACCESS_TOKEN` | Set either TMDB credential to load film metadata. |
| `MDBLIST_API_KEY` | Loads external film-source ratings. |
| `ORACLE_USER` | Oracle schema username. |
| `ORACLE_PASSWORD` | Oracle schema password. |
| `ORACLE_CONNECT_STRING` | Oracle host, port, and service name, for example `host:1521/service_name`. |

Once the server reports that it is listening, open <http://localhost:3000>. Check <http://localhost:3000/api/health> to see which external services and Oracle settings are configured. The main website is served by `server.js`; run `npm start` from the repository root.

### Database preparation

The repository does not include the original base-table creation script or a copy of the hosted Oracle data. Use a prepared Oracle schema containing `Cinemas`, `Employees`, `Cinema_Halls`, `Movies`, `Customers`, `Showtimes`, and `Bookings`.

For a new empty schema, create those base tables first, then apply `schema-pricing-seats-migration.sql` once. This migration adds showtime prices and the `Hall_Seats` seat map, and updates `Bookings` to reference a seat. It assumes `Showtimes` and `Bookings` are empty; do not rerun it against a populated schema without reviewing and adapting the migration.

`seed-database.mjs` is optional sample data for an empty, prepared schema. It inserts 5 cinemas, 75 halls, 50 employees, 100 customers, 20 films, 7,800 seats, and 9,900 showtimes. It does not clear existing data and should not be run again on populated tables. Run it from the repository root only after the database schema and migration are ready:

```powershell
node seed-database.mjs
```

`fix-seat-row-numbering.sql` is only for correcting older seeded seat rows whose displayed numbers are incorrect. It updates data and commits; do not apply it unless that correction is needed.

### Project files

- `server.js` — web server and API endpoints.
- `public/` — website interface, styles, and browser code.
- `schema-pricing-seats-migration.sql` and `fix-seat-row-numbering.sql` — Oracle schema/data updates.
- `seed-database.mjs` — optional sample-data loader.
- `ER Digram/` — Chen ER diagram in SVG and PNG formats.
- `reports/` — English and Arabic project reports.
- `my_app/` — generated Oracle application starter; the main cinema website is run from the repository root, not from this subfolder.

### Demo scope and security

The password field is present for the university demo, but passwords are not validated. Customer and employee identity is checked against the registered phone number, with the employee's cinema number also required. This is not production-grade authentication. No payment provider is integrated. Keep all API keys and Oracle credentials in `.env` or your hosting provider's secret settings; never place them in `public/` or commit them to Git.

### Project documents

- [Chen ER diagram (SVG)](ER%20Digram/cinema-management-chen-er-diagram.svg) · [PNG](ER%20Digram/cinema-management-chen-er-diagram.png)
- [Project report (English), PDF](reports/Cinema_Management_Database_Project_Report.pdf)
- [Project report (English), editable Word](reports/Cinema_Management_Database_Project_Report.docx)
- [Project report (Arabic), PDF](reports/Cinema_Management_Database_Project_Report_AR.pdf)
- [Project report (Arabic), editable Word](reports/Cinema_Management_Database_Project_Report_AR.docx)

---

## العربية

### نبذة عن المشروع

مشروع جامعي يجمع بين موقع لاكتشاف الأفلام وحجزها، وواجهة للموظفين لإدارة الأفلام والعروض. واجهة الموقع عربية باتجاه RTL، ويتضمن الموقع خيارًا لطلب بيانات الأفلام من TMDB بالعربية أو الإنجليزية.

قاعدة بيانات Oracle هي المصدر الأساسي للأفلام المدرجة محليًا والسينمات والقاعات والعروض والمقاعد والعملاء والموظفين والحجوزات. يوفّر TMDB الملصقات والخلفيات والأوصاف والعروض الدعائية للأفلام المحلية المطابقة، بينما يوفّر MDBList تقييمات المصادر الخارجية. نتائج الخدمات الخارجية لا تضيف أفلامًا إلى كتالوج Oracle.

### الوظائف الرئيسية

- استعراض الأفلام الموجودة في Oracle والبحث عنها وتصفيتها.
- عرض بيانات TMDB باللغة المختارة، مثل الملصق والخلفية والوصف والعرض الدعائي، مع تقييمات MDBList.
- مقارنة عروض السينمات وأسعار التذاكر، ومعرفة المقاعد المتاحة، وحجز المقعد وإلغاء الحجوزات المؤهلة.
- تمكين الموظف من إضافة فيلم وجدولة عروضه حسب السينما والقاعة والفترة والتوقيت والسعر.
- حفظ بيانات العملاء والمقاعد والعروض والحجوزات في Oracle.

### تصميم قاعدة البيانات

يستخدم التطبيق قاعدة بيانات Oracle علائقية. يمثّل كل مفهوم أساسي بجدول مستقل: `Cinemas` و`Employees` و`Cinema_Halls` و`Hall_Seats` و`Movies` و`Customers` و`Showtimes` و`Bookings`. تحدد المفاتيح الأساسية السجلات، وتربط المفاتيح الخارجية السجلات المرتبطة ببعضها. تظل Oracle المصدر المعتمد لكتالوج الأفلام المحلي وعمليات الحجز؛ ويُستخدم TMDB وMDBList لإثراء معلومات العرض والتقييمات فقط.

### مخطط الكيانات والعلاقات (ER Diagram)

يوثّق النموذج المفاهيمي بمخطط Chen. تمثل المستطيلات الكيانات، والمعينات العلاقات، والأشكال البيضاوية السمات. تشير السمات المسطّر تحتها إلى المفاتيح الأساسية، وتوضح التسميات بجانب العلاقات عدد السجلات المرتبطة.

[عرض مخطط Chen لقاعدة بيانات إدارة السينما](ER%20Digram/cinema-management-chen-er-diagram.png)

### العلاقات بين الجداول (Table Relationships)

- يمكن للسينما الواحدة أن تضم عدة موظفين وعدة قاعات، بينما يتبع كل موظف وكل قاعة سينما واحدة.
- يمكن للقاعة الواحدة أن تحتوي عدة مقاعد وأن تستضيف عدة عروض، ويتبع كل مقعد وكل عرض قاعة واحدة.
- يمكن للفيلم الواحد أن تكون له عروض متعددة، بينما يخص كل عرض فيلمًا واحدًا في قاعة واحدة بموعد محدد.
- يمكن للعميل إجراء حجوزات متعددة، ويمكن للعرض الواحد أن يضم حجوزات متعددة. ويشير كل حجز إلى مقعد في القاعة التي يُقام فيها العرض.
- تُفرض علاقة المقعد بالعرض معًا حتى لا يستطيع الحجز استخدام مقعد من قاعة أخرى. وتسمح قاعدة فريدة بحجز نشط واحد فقط للمقعد نفسه في العرض ذاته. وتبقى الحجوزات الملغاة محفوظة كسجل تاريخي، مع تحرير المقعد.

### خطوات التطبيع (Normalization Process)

يتبع المخطط مبادئ التطبيع العلائقي لتقليل تكرار المعلومات ومشكلات تحديثها:

1. **الصيغة الطبيعية الأولى (1NF):** يمثل كل صف سجلًا واحدًا، ويحتوي كل عمود قيمة مفردة. تُخزّن المقاعد والعروض كسجلات منفصلة بدل وضعها في قوائم داخل سجل السينما أو الفيلم.
2. **الصيغة الطبيعية الثانية (2NF):** تصف السمات غير المفتاحية السجل الذي يحدده المفتاح الأساسي للجدول. وتُستخدم معرّفات مثل `Cinema_ID` و`Movie_ID` و`Showtime_ID` لإبقاء سمات كل كيان مرتبطة بسجله.
3. **الصيغة الطبيعية الثالثة (3NF):** تُخزّن تفاصيل كل كيان في جدوله وتُربط الجداول بالمفاتيح. فمثلًا، يُخزّن اسم السينما في `Cinemas`، ويشير الموظف إلى السينما باستخدام `Cinema_ID`.

يوجد حقلان في الحجوزات لأغراض سلامة العمليات: يحتفظ `Bookings.Ticket_Price` بالسعر وقت الحجز، ويُستخدم `Bookings.Hall_ID` ضمن مفتاح خارجي مركب للتأكد من أن المقعد يتبع قاعة العرض. يحافظ ذلك على تاريخ السعر ويمنع إسناد مقعد غير صحيح.

##### استعلامات SQL في المشروع

يرسل المتصفح الطلبات إلى واجهة Node.js البرمجية، ولا يتصل مباشرة بقاعدة Oracle. يستخدم الخادم مشغّل `oracledb` والدالة `connection.execute()` لتنفيذ SQL. تقتصر الأمثلة التالية على الصيغة الأساسية `SELECT * FROM` واستخدام `AS` لإعطاء اسم بديل للعمود:

```sql
SELECT * FROM Movies;
SELECT * FROM Cinemas;
SELECT * FROM Showtimes;

SELECT Movie_Name AS Film_Title FROM Movies;
SELECT Cinema_Name AS Cinema, City AS City_Name FROM Cinemas;
SELECT Showtime_ID AS Screening_Number, Ticket_Price AS Ticket_Cost FROM Showtimes;
```

### التقنيات

- خادم HTTP باستخدام Node.js، وواجهة HTML وCSS وJavaScript تعمل في المتصفح.
- قاعدة بيانات Oracle من خلال مشغّل Node.js المسمى `oracledb`.
- TMDB لبيانات الأفلام وMDBList للتقييمات الخارجية.

### المتطلبات

- Node.js الإصدار 20 أو أحدث، مع npm.
- قاعدة بيانات Oracle يمكن للجهاز الذي يشغّل المشروع الوصول إليها، وتحتوي الجداول الأساسية للمشروع مع صلاحية القراءة والكتابة.
- بيانات اعتماد TMDB ومفتاح MDBList لعرض تفاصيل الأفلام والتقييمات الخارجية. يمكن تشغيل الموقع من دونها، لكن ميزات هذه الخدمات لن تتوفر.
- إعدادات اتصال Oracle لتشغيل وظائف كتالوج الأفلام والعروض والمقاعد والحجوزات والموظفين المرتبطة بقاعدة البيانات.

### تشغيل المشروع محليًا على Windows

افتح PowerShell داخل مجلد المستودع ونفّذ:

```powershell
npm install
Copy-Item .env.example .env
notepad .env
npm start
```

أدخل في ملف `.env` بيانات حساباتك وقاعدة بياناتك. لا ترفع هذا الملف إلى GitHub.

| المتغير | الاستخدام |
| --- | --- |
| `PORT` | منفذ خادم الموقع؛ القيمة الافتراضية `3000`. |
| `TMDB_API_KEY` أو `TMDB_READ_ACCESS_TOKEN` | ضع إحدى بيانات TMDB لتشغيل بيانات الأفلام. |
| `MDBLIST_API_KEY` | جلب تقييمات مصادر الأفلام الخارجية. |
| `ORACLE_USER` | اسم مستخدم مخطط Oracle. |
| `ORACLE_PASSWORD` | كلمة مرور مخطط Oracle. |
| `ORACLE_CONNECT_STRING` | مضيف Oracle والمنفذ واسم الخدمة، مثل `host:1521/service_name`. |

بعد ظهور رسالة تفيد بأن الخادم يعمل، افتح <http://localhost:3000>. ويمكن مراجعة حالة إعداد الخدمات وOracle من <http://localhost:3000/api/health>. ملف `server.js` يشغّل الموقع وواجهاته البرمجية؛ ابدأ الأمر `npm start` من المجلد الرئيسي للمستودع.

### تجهيز قاعدة البيانات

المستودع لا يحتوي على ملف إنشاء الجداول الأساسية الأصلي أو نسخة من بيانات Oracle المستضافة. يلزم استخدام مخطط Oracle جاهز يحتوي جداول `Cinemas` و`Employees` و`Cinema_Halls` و`Movies` و`Customers` و`Showtimes` و`Bookings`.

عند إعداد مخطط جديد وفارغ، أنشئ الجداول الأساسية أولًا، ثم طبّق `schema-pricing-seats-migration.sql` مرة واحدة. تضيف هذه الترقية أسعار العروض وخريطة المقاعد في `Hall_Seats`، وتحدّث `Bookings` ليرتبط المقعد بالحجز. تفترض الترقية أن جدولي `Showtimes` و`Bookings` فارغان؛ لا تُعِد تطبيقها على قاعدة تحتوي بيانات قبل مراجعتها وتعديلها بما يناسبها.

الملف `seed-database.mjs` اختياري لإضافة بيانات تجريبية إلى مخطط جاهز وفارغ. يضيف 5 سينمات و75 قاعة و50 موظفًا و100 عميل و20 فيلمًا و7,800 مقعد و9,900 عرض. لا يحذف البيانات الموجودة، لذلك لا تشغّله مرة أخرى على جداول معبأة. شغّله من المجلد الرئيسي فقط بعد تجهيز المخطط والترقية:

```powershell
node seed-database.mjs
```

الملف `fix-seat-row-numbering.sql` مخصص فقط لتصحيح أرقام المقاعد في البيانات التجريبية القديمة إذا كانت أرقامها المعروضة غير صحيحة. ينفّذ تحديثًا ويحفظه؛ لا تطبّقه ما لم تكن بحاجة إلى هذا التصحيح.

### ملفات المشروع

- `server.js` — خادم الموقع والواجهات البرمجية.
- `public/` — ملفات الواجهة والتنسيقات وبرمجة المتصفح.
- `schema-pricing-seats-migration.sql` و`fix-seat-row-numbering.sql` — تحديثات مخطط Oracle والبيانات.
- `seed-database.mjs` — أداة اختيارية لإضافة البيانات التجريبية.
- `ER Digram/` — مخطط Chen بصيغتي SVG وPNG.
- `reports/` — تقرير المشروع بالإنجليزية والعربية.
- `my_app/` — قالب تطبيق Oracle مولّد؛ تشغيل موقع السينما يكون من المجلد الرئيسي للمستودع، وليس من هذا المجلد الفرعي.

### نطاق النسخة التجريبية والأمان

حقل كلمة المرور موجود لأغراض عرض المشروع الجامعي، لكن النظام لا يتحقق من كلمة المرور. يعتمد تحديد العميل أو الموظف على رقم الجوال المسجل، ويتطلب دخول الموظف أيضًا رقم السينما. لذلك لا يُعد أسلوب تسجيل الدخول مناسبًا للاستخدام الإنتاجي. لا يوجد مزود دفع مدمج. احتفظ بمفاتيح API وبيانات Oracle في `.env` أو في إعدادات الأسرار لدى خدمة الاستضافة؛ لا تضعها في `public/` ولا ترفعها إلى Git.

### مستندات المشروع

- [مخطط Chen بصيغة SVG](ER%20Digram/cinema-management-chen-er-diagram.svg) · [PNG](ER%20Digram/cinema-management-chen-er-diagram.png)
- [تقرير المشروع بالإنجليزية، PDF](reports/Cinema_Management_Database_Project_Report.pdf)
- [تقرير المشروع بالإنجليزية، Word قابل للتعديل](reports/Cinema_Management_Database_Project_Report.docx)
- [تقرير المشروع بالعربية، PDF](reports/Cinema_Management_Database_Project_Report_AR.pdf)
- [تقرير المشروع بالعربية، Word قابل للتعديل](reports/Cinema_Management_Database_Project_Report_AR.docx)
