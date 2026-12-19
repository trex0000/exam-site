# เว็บข้อสอบ ห้องเรียนเด็กRex (เฟส 1)

เว็บนิ่งสำหรับ GitHub Pages ให้นักเรียนทำข้อสอบภาษาอังกฤษ ตรวจคำตอบทันที แล้วส่งคะแนนลง Google Sheet

## โครงสร้างไฟล์

```
index.html            หน้าแรก: เลือกระดับชั้น แล้วเลือกพาร์ตที่จะฝึก
exam.html             หน้าทำข้อสอบ (exam.html?bank=p6&part=vocabulary)
css/student.css       หน้าตาฝั่งนักเรียน (หน้าแรก ห้องสอบ ผลคะแนน)
css/teacher.css       หน้าตาห้องพักครู (ครบในไฟล์เดียว ธีมเดียวกับฝั่งนักเรียน)
css/style.css         ไฟล์ธีมเก่า ไม่มีหน้าไหนโหลดแล้ว
teacher.html          ห้องพักครู (teacher.html?demo=1 คือโหมดตัวอย่าง)
js/teacher.js         ตรรกะห้องพักครู
js/ui.js              โหมดมืด ขนาดตัวอักษร ไอคอน และคำคม
js/app.js             โหลดคลังโจทย์, แสดงข้อสอบ/บทความ, จับเวลา, ตรวจคำตอบ
js/api.js             saveScore() ฟังก์ชันเดียวที่ส่งคะแนน
exams/index.json      รายชื่อระดับชั้นในฟอร์ม และรายชื่อคลังโจทย์แต่ละชั้น
data/p6.json ...      คลังโจทย์ 1 ไฟล์ต่อ 1 ชั้น ({ passages, questions })
apps-script/Code.gs   โค้ดหลังบ้าน วางใน Apps Script ของ Sheet
```

## ตั้งค่า Google Sheet (ครูทำครั้งเดียว)

1. สร้าง Google Sheet เปล่า
2. เมนู **ส่วนขยาย > Apps Script** ลบโค้ดเดิม แล้ววางโค้ดจาก `apps-script/Code.gs` กดบันทึก
3. กด **Deploy > New deployment** เลือกประเภท **Web app**
   - Execute as: **Me**
   - Who has access: **Anyone**
4. กด Deploy แล้วกดอนุญาตสิทธิ์ (ถ้าขึ้นว่าแอปไม่ได้รับการยืนยัน ให้กด Advanced > Go to ... )
5. คัดลอก **Web app URL** (ลงท้ายด้วย `/exec`) ไปวางที่ `SCRIPT_URL` ในไฟล์ `js/api.js`

ระบบจะสร้างแท็บ `Scores` พร้อมหัวตารางให้เองเมื่อมีคนส่งคะแนนครั้งแรก
ได้ 1 แถวต่อ 1 พาร์ต คอลัมน์สุดท้าย "รหัสการส่ง" ใช้กันคะแนนซ้ำเวลาเน็ตหลุดแล้วส่งใหม่

ถ้าแก้ Code.gs ภายหลัง ต้องกด **Deploy > Manage deployments > แก้ไข > New version** URL เดิมจะใช้ต่อได้

## คลังโจทย์และการเพิ่มข้อสอบ

แต่ละชั้นมีไฟล์ `data/<ชั้น>.json` หน้าแรกจะแบ่งโจทย์เป็นชุดฝึกตามค่า `part` อัตโนมัติ (1 พาร์ต = 1 ชุด)

```json
{
  "passages": [ { "id": "p6-read-P01", "type": "reading", "title": "...", "text": "..." } ],
  "questions": [
    { "id": "p6-voc-0001", "level": "p6", "exam": "entrance-m1", "part": "vocabulary",
      "topic": "family", "cefr": "A1", "difficulty": 1, "passageId": null,
      "question": "My father's sister is my ___.", "choices": ["cousin","niece","aunt","uncle"],
      "answer": 2, "explanation_th": "..." }
  ]
}
```

- `answer` คือลำดับตัวเลือกที่ถูก เริ่มนับจาก 0
- `passageId` ผูกคำถามกับบทความ (cloze, reading, conversation ฯลฯ) ใน cloze คำถามคือ `(1)` และในบทความเขียนช่องว่างเป็น `(1) ___`
- ในพาร์ต error ใส่ `[คำ]` เพื่อขีดเส้นใต้
- เพิ่มชั้นใหม่: วางไฟล์ใน `data/` แล้วเพิ่มบรรทัดใน `banks` ของ `exams/index.json`

## ลองบนเครื่อง

ต้องเปิดผ่านเว็บเซิร์ฟเวอร์ (เปิดไฟล์ตรง ๆ จะโหลด JSON ไม่ได้) เช่น `python3 -m http.server` แล้วเข้า http://localhost:8000
ถ้า `SCRIPT_URL` ยังว่าง เว็บจะทำงานแบบโหมดทดลอง ไม่ส่งคะแนนจริง
