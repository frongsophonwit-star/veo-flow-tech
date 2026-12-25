import Link from "next/link";
import { ArrowLeft, Database, KeyRound, ShieldCheck, Trash2, UserCheck } from "lucide-react";

export default function PrivacyPolicyPage() {
  return (
    <div className="max-w-3xl mx-auto space-y-6 py-4">
      <div className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="h-11 w-11 rounded-xl bg-emerald-600/15 border border-emerald-500/30 flex items-center justify-center shrink-0">
            <ShieldCheck className="h-5 w-5 text-emerald-400" />
          </div>
          <div>
            <h1 className="text-2xl font-bold text-white">
              นโยบายความเป็นส่วนตัว (PDPA)
            </h1>
            <p className="text-xs text-slate-400 mt-0.5">
              VEO FLOW TECH โดย Tech Flow · สอดคล้องตาม พ.ร.บ. คุ้มครองข้อมูลส่วนบุคคล (PDPA) และ Google Play Data Safety
            </p>
          </div>
        </div>

        <Link
          href="/editor"
          className="inline-flex items-center gap-1.5 h-9 px-3 rounded-lg border border-slate-700 bg-slate-900 hover:bg-slate-800 text-xs font-medium text-slate-200 shrink-0"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          กลับห้องตัดต่อ
        </Link>
      </div>

      <section className="rounded-xl border border-slate-800 bg-slate-900/75 p-5 space-y-3">
        <h2 className="text-base font-semibold text-white flex items-center gap-2">
          <Database className="h-4 w-4 text-cyan-400" />
          1. การประมวลผลวิดีโอแบบทำงานในเครื่อง (Local-First)
        </h2>
        <p className="text-sm text-slate-300 leading-relaxed">
          ไฟล์วิดีโอ ภาพ เสียงพากย์ และโปรเจกต์ตัดต่อทั้งหมดของคุณถูกจัดเก็บและประมวลผลด้วย FFmpeg.wasm{" "}
          <strong>ภายในอุปกรณ์ของคุณเอง (IndexedDB)</strong>{" "}
          ระบบไม่มีการอัปโหลดไฟล์วิดีโอต้นฉบับหรือวิดีโอที่ส่งออกไปยังเซิร์ฟเวอร์ภายนอก
        </p>
      </section>

      <section className="rounded-xl border border-slate-800 bg-slate-900/75 p-5 space-y-3">
        <h2 className="text-base font-semibold text-white flex items-center gap-2">
          <UserCheck className="h-4 w-4 text-blue-400" />
          2. ข้อมูลบัญชีผู้ใช้ที่จัดเก็บเมื่อเข้าสู่ระบบ Google
        </h2>
        <p className="text-sm text-slate-300 leading-relaxed">
          หากคุณเลือกเข้าสู่ระบบด้วยบัญชี Google ผ่าน Firebase Authentication ระบบจะจัดเก็บเฉพาะข้อมูลเท่าที่จำเป็น ได้แก่:
        </p>
        <ul className="list-disc list-inside text-sm text-slate-300 space-y-1">
          <li>รหัสผู้ใช้ (UID), อีเมล (Email), ชื่อที่แสดง (Display Name) และรูปโปรไฟล์</li>
          <li>สิทธิ์การใช้งานแพ็กเกจ (Free / Pro / Owner) และยอดเครดิต AI คงเหลือ</li>
        </ul>
      </section>

      <section className="rounded-xl border border-slate-800 bg-slate-900/75 p-5 space-y-3">
        <h2 className="text-base font-semibold text-white flex items-center gap-2">
          <KeyRound className="h-4 w-4 text-amber-400" />
          3. ความปลอดภัยของคีย์ AI ส่วนตัว (BYOK)
        </h2>
        <p className="text-sm text-slate-300 leading-relaxed">
          หากคุณกรอกคีย์ Gemini API หรือ fal.ai API ส่วนตัวในหน้า{" "}
          <Link href="/settings" className="text-cyan-400 hover:underline">
            ตั้งค่า
          </Link>{" "}
          คีย์ดังกล่าวจะถูกเก็บไว้เฉพาะใน <code className="font-mono text-xs text-cyan-300">localStorage</code>{" "}
          ของเบราว์เซอร์บนอุปกรณ์ของคุณเท่านั้น และส่งผ่าน HTTP Header แบบชั่วคราวขณะเรียกใช้งาน AI โดยไม่มีการบันทึกหรือเก็บ Log ไว้บนเซิร์ฟเวอร์
        </p>
      </section>

      <section className="rounded-xl border border-rose-500/25 bg-rose-950/10 p-5 space-y-3">
        <h2 className="text-base font-semibold text-rose-200 flex items-center gap-2">
          <Trash2 className="h-4 w-4 text-rose-400" />
          4. สิทธิ์ในการขอลบบัญชีและข้อมูลถาวร
        </h2>
        <p className="text-sm text-slate-300 leading-relaxed">
          คุณสามารถลบบัญชีผู้ใช้และข้อมูลโปรไฟล์ในฐานข้อมูล Firebase ออกจากระบบได้ด้วยตนเองตลอดเวลา
          โดยคลิกที่เมนูบัญชีมุมขวาบน → เลือก <strong>&ldquo;ลบบัญชีถาวร&rdquo;</strong> → พิมพ์{" "}
          <code className="font-mono text-xs text-rose-300">DELETE</code> เพื่อยืนยัน
          ระบบจะลบทั้งข้อมูลใน Firestore และบัญชี Firebase Authentication ทันที ส่วนข้อมูลโปรเจกต์ในเครื่องสามารถล้างได้ที่หน้า{" "}
          <Link href="/settings" className="text-cyan-400 hover:underline">
            ตั้งค่า
          </Link>
        </p>
      </section>
    </div>
  );
}
