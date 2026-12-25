import type { Language } from "@/types/studio";

/**
 * Consistent Thai-first UI terminology for VEO FLOW TECH.
 * Default application language: Thai ("th").
 * Default AI generation language: English ("en").
 */
export interface TranslationDictionary {
  brand: {
    name: string;
    edition: string;
    owner: string;
    tagline: string;
  };
  nav: {
    dashboard: string;
    studio: string;
    motion: string;
    audio: string;
    editor: string;
    library: string;
    models: string;
    settings: string;
    more: string;
    collapseSidebar: string;
    expandSidebar: string;
    closeMenu: string;
    primaryNavigation: string;
    mobileNavigation: string;
  };
  status: {
    localFirstReady: string;
    offlineCapable: string;
    providerNotConfigured: string;
    phasePlanned: string;
    activePhase: string;
    ready: string;
  };
  common: {
    language: string;
    aiLanguageLabel: string;
    aiLanguageValue: string;
    createProject: string;
    openStudio: string;
    openSettings: string;
    save: string;
    saved: string;
    cancel: string;
    delete: string;
    confirmDelete: string;
    projectName: string;
    description: string;
    aspectRatio: string;
    noProjectsYet: string;
    projects: string;
    mediaAssets: string;
    generationJobs: string;
    savedPrompts: string;
    qualityDraft: string;
    qualityBalanced: string;
    qualityHigh: string;
  };
  pages: {
    dashboard: {
      title: string;
      subtitle: string;
      quickActions: string;
      recentProjects: string;
      recentProjectsDesc: string;
      systemReadiness: string;
      systemReadinessDesc: string;
      newProjectTitle: string;
      newProjectDesc: string;
      localDbLabel: string;
      cloudProvidersLabel: string;
      personalModeLabel: string;
    };
    studio: {
      title: string;
      subtitle: string;
      notice: string;
    };
    motion: {
      title: string;
      subtitle: string;
      notice: string;
    };
    audio: {
      title: string;
      subtitle: string;
      notice: string;
    };
    editor: {
      title: string;
      subtitle: string;
      notice: string;
    };
    library: {
      title: string;
      subtitle: string;
      notice: string;
      localProjectsTitle: string;
      quickProjectPlaceholder: string;
    };
    models: {
      title: string;
      subtitle: string;
      notice: string;
    };
    settings: {
      title: string;
      subtitle: string;
      preferencesTitle: string;
      preferencesDesc: string;
      languageLabel: string;
      qualityProfileLabel: string;
      defaultAspectRatioLabel: string;
      localStoragePathLabel: string;
      ffmpegPathLabel: string;
      securityNoteTitle: string;
      securityNoteBody: string;
    };
  };
}

export const translations: Record<Language, TranslationDictionary> = {
  th: {
    brand: {
      name: "VEO FLOW TECH",
      edition: "รุ่นส่วนบุคคล",
      owner: "Tech Flow",
      tagline: "สตูดิโอสร้างวิดีโอปัญญาประดิษฐ์ส่วนบุคคลแบบทำงานร่วมกับเครื่องและคลาวด์",
    },
    nav: {
      dashboard: "หน้าหลัก",
      studio: "สร้างวิดีโอ",
      motion: "ควบคุมการเคลื่อนไหว",
      audio: "ห้องเสียง",
      editor: "ตัดต่อวิดีโอ",
      library: "คลังผลงาน",
      models: "ศูนย์รวมโมเดล",
      settings: "ตั้งค่า",
      more: "เพิ่มเติม",
      collapseSidebar: "ย่อแถบนำทางด้านข้าง",
      expandSidebar: "ขยายแถบนำทางด้านข้าง",
      closeMenu: "ปิดเมนู",
      primaryNavigation: "แถบนำทางหลัก",
      mobileNavigation: "แถบนำทางสำหรับมือถือ",
    },
    status: {
      localFirstReady: "โหมดทำงานในเครื่องพร้อมใช้งาน",
      offlineCapable: "ใช้งานออฟไลน์ได้ (IndexedDB)",
      providerNotConfigured: "ยังไม่ได้ตั้งค่าคีย์ผู้ให้บริการคลาวด์",
      phasePlanned: "เตรียมพร้อมสำหรับระยะถัดไป",
      activePhase: "พร้อมใช้งาน",
      ready: "พร้อม",
    },
    common: {
      language: "ภาษาอินเทอร์เฟซ",
      aiLanguageLabel: "ภาษาคำสั่งสำหรับโมเดลสร้างวิดีโอ",
      aiLanguageValue: "ภาษาอังกฤษ (ค่าเริ่มต้นสำหรับ AI)",
      createProject: "สร้างโปรเจกต์ใหม่",
      openStudio: "เปิดสตูดิโอวิดีโอ",
      openSettings: "ไปที่การตั้งค่า",
      save: "บันทึก",
      saved: "บันทึกเรียบร้อยแล้ว",
      cancel: "ยกเลิก",
      delete: "ลบ",
      confirmDelete: "ยืนยันการลบ",
      projectName: "ชื่อโปรเจกต์",
      description: "รายละเอียด",
      aspectRatio: "อัตราส่วนภาพ",
      noProjectsYet: "ยังไม่มีโปรเจกต์ — สร้างโปรเจกต์แรกของคุณได้เลย",
      projects: "โปรเจกต์",
      mediaAssets: "ไฟล์สื่อ",
      generationJobs: "งานสร้างวิดีโอ",
      savedPrompts: "พรอมต์ที่บันทึก",
      qualityDraft: "ฉบับร่าง (Draft)",
      qualityBalanced: "สมดุล (Balanced)",
      qualityHigh: "คุณภาพสูง (High)",
    },
    pages: {
      dashboard: {
        title: "แดชบอร์ดสตูดิโอ",
        subtitle: "ภาพรวมโปรเจกต์ สถานะความพร้อมของระบบ และทางลัดเข้าสู่เครื่องมือสร้างวิดีโอ",
        quickActions: "ทางลัดการทำงาน",
        recentProjects: "โปรเจกต์ล่าสุดในเครื่อง",
        recentProjectsDesc: "จัดเก็บข้อมูลแบบทำงานในเครื่องก่อน (IndexedDB / Dexie.js)",
        systemReadiness: "สถานะความพร้อมของระบบ",
        systemReadinessDesc: "ตรวจสอบสถานะเครื่องมือในเครื่องและผู้ให้บริการคลาวด์",
        newProjectTitle: "สร้างโปรเจกต์วิดีโอใหม่",
        newProjectDesc: "บันทึกข้อมูลโปรเจกต์ลงฐานข้อมูลในเครื่องทันทีโดยไม่ต้องใช้คีย์คลาวด์",
        localDbLabel: "ฐานข้อมูลในเครื่อง (IndexedDB)",
        cloudProvidersLabel: "ผู้ให้บริการคลาวด์ (fal.ai / Gemini)",
        personalModeLabel: "โหมดส่วนบุคคล (เก็บคีย์ฝั่งเซิร์ฟเวอร์)",
      },
      studio: {
        title: "สตูดิโอวิดีโอ",
        subtitle: "สร้างวิดีโอจากข้อความ (Text-to-Video) และจากภาพ (Image-to-Video)",
        notice:
          "หน้าโครงสร้างหลักพร้อมนำทางแล้ว — ระบบอัปโหลดภาพ พรีวิว พรีเซ็ตสไตล์ และตัวแก้ไขพรอมต์ไทย/อังกฤษจะเปิดใช้งานในระยะที่ 2",
      },
      motion: {
        title: "ควบคุมการเคลื่อนไหว",
        subtitle: "กำหนดการเคลื่อนไหวกล้อง ตัวละคร แสง บรรยากาศ และตัวสร้างพรอมต์แบบมีโครงสร้าง",
        notice:
          "แผงควบคุมกล้องภาษาไทยที่แปลงเป็นคำสั่งภาษาอังกฤษสำหรับ AI และตัวสร้างพรอมต์ 10 ส่วน จะเปิดใช้งานในระยะที่ 3",
      },
      audio: {
        title: "ห้องเสียง",
        subtitle: "จัดการเสียงบรรยากาศ เอฟเฟกต์เสียง ดนตรีประกอบ เสียงพากย์ และการมิกซ์ด้วย FFmpeg",
        notice:
          "ไทม์ไลน์เสียง การปรับระดับเสียง เฟดเข้า/ออก และการประมวลผลผ่าน FFmpeg ในเครื่องจะเปิดใช้งานในระยะที่ 5",
      },
      editor: {
        title: "ตัดต่อวิดีโอ",
        subtitle: "ไทม์ไลน์ตัดต่อหลายคลิป จัดเรียงฉาก ตัดแต่ง และส่งออกไฟล์ MP4 (H.264)",
        notice:
          "ไทม์ไลน์ตัดต่อวิดีโอหลายคลิปและการส่งออกไฟล์ MP4 จะเปิดใช้งานในระยะที่ 6",
      },
      library: {
        title: "คลังผลงาน",
        subtitle: "จัดการโปรเจกต์ ภาพต้นฉบับ วิดีโอที่สร้าง ไฟล์เสียง และภาพปก",
        notice:
          "ระบบจัดการไฟล์สื่อเต็มรูปแบบ การส่งออก/นำเข้าโปรเจกต์ และโฟลเดอร์จัดเก็บใน Windows จะเปิดใช้งานในระยะที่ 6",
        localProjectsTitle: "โปรเจกต์ทั้งหมดในเครื่อง",
        quickProjectPlaceholder: "ระบุชื่อโปรเจกต์ใหม่...",
      },
      models: {
        title: "ศูนย์โมเดล",
        subtitle: "จัดการผู้ให้บริการ fal.ai และ Gemini ตรวจสอบความสามารถโมเดลและประมาณการค่าใช้จ่าย",
        notice:
          "ตัวเชื่อมต่อผู้ให้บริการ fal.ai และ Gemini ทะเบียนความสามารถโมเดล และตัวเลือกโมเดลอัตโนมัติ (Model Router) จะเปิดใช้งานในระยะที่ 4",
      },
      settings: {
        title: "ตั้งค่าระบบ",
        subtitle: "กำหนดภาษา โปรไฟล์คุณภาพ เส้นทางจัดเก็บไฟล์ในเครื่อง และเส้นทาง FFmpeg",
        preferencesTitle: "ค่าเริ่มต้นของสตูดิโอ",
        preferencesDesc: "การตั้งค่าทั้งหมดจะถูกบันทึกไว้ในฐานข้อมูลในเครื่อง (IndexedDB)",
        languageLabel: "ภาษาของอินเทอร์เฟซ",
        qualityProfileLabel: "โปรไฟล์คุณภาพเริ่มต้น",
        defaultAspectRatioLabel: "อัตราส่วนภาพเริ่มต้น",
        localStoragePathLabel: "โฟลเดอร์จัดเก็บโปรเจกต์บน Windows",
        ffmpegPathLabel: "เส้นทางไฟล์ FFmpeg (กรณีไม่ได้ติดตั้งใน PATH)",
        securityNoteTitle: "ความปลอดภัยของคีย์เชื่อมต่อ (API Key)",
        securityNoteBody:
          "คีย์สำหรับ fal.ai และ Gemini ต้องกำหนดผ่านไฟล์ .env.local ฝั่งเซิร์ฟเวอร์ (หรือคลังข้อมูลปลอดภัยของ Tauri) เท่านั้น ระบบจะไม่ส่งคีย์ไปยังเบราว์เซอร์โดยเด็ดขาด",
      },
    },
  },
  en: {
    brand: {
      name: "VEO FLOW TECH",
      edition: "รุ่นส่วนบุคคล (Personal Edition)",
      owner: "Tech Flow",
      tagline: "สตูดิโอสร้างวิดีโอปัญญาประดิษฐ์ส่วนบุคคล (Hybrid Local + Cloud AI)",
    },
    nav: {
      dashboard: "หน้าหลัก",
      studio: "สร้างวิดีโอ",
      motion: "ควบคุมการเคลื่อนไหว",
      audio: "ห้องเสียง",
      editor: "ตัดต่อวิดีโอ",
      library: "คลังผลงาน",
      models: "ศูนย์รวมโมเดล",
      settings: "ตั้งค่า",
      more: "เพิ่มเติม",
      collapseSidebar: "ย่อแถบนำทางด้านข้าง",
      expandSidebar: "ขยายแถบนำทางด้านข้าง",
      closeMenu: "ปิดเมนู",
      primaryNavigation: "แถบนำทางหลัก",
      mobileNavigation: "แถบนำทางสำหรับมือถือ",
    },
    status: {
      localFirstReady: "โหมดทำงานในเครื่องพร้อมใช้งาน",
      offlineCapable: "ใช้งานออฟไลน์ได้ (IndexedDB)",
      providerNotConfigured: "ยังไม่ได้ตั้งค่าคีย์ผู้ให้บริการคลาวด์",
      phasePlanned: "เตรียมพร้อมสำหรับระยะถัดไป",
      activePhase: "พร้อมใช้งาน",
      ready: "พร้อม",
    },
    common: {
      language: "ภาษาอินเทอร์เฟซ",
      aiLanguageLabel: "ภาษาคำสั่งสำหรับโมเดลสร้างวิดีโอ",
      aiLanguageValue: "ภาษาอังกฤษ (ค่าเริ่มต้นสำหรับ AI)",
      createProject: "สร้างโปรเจกต์ใหม่",
      openStudio: "เปิดสตูดิโอวิดีโอ",
      openSettings: "ไปที่การตั้งค่า",
      save: "บันทึก",
      saved: "บันทึกเรียบร้อยแล้ว",
      cancel: "ยกเลิก",
      delete: "ลบ",
      confirmDelete: "ยืนยันการลบ",
      projectName: "ชื่อโปรเจกต์",
      description: "รายละเอียด",
      aspectRatio: "อัตราส่วนภาพ",
      noProjectsYet: "ยังไม่มีโปรเจกต์ — สร้างโปรเจกต์แรกของคุณได้เลย",
      projects: "โปรเจกต์",
      mediaAssets: "ไฟล์สื่อ",
      generationJobs: "งานสร้างวิดีโอ",
      savedPrompts: "พรอมต์ที่บันทึก",
      qualityDraft: "ฉบับร่าง (Draft)",
      qualityBalanced: "สมดุล (Balanced)",
      qualityHigh: "คุณภาพสูง (High)",
    },
    pages: {
      dashboard: {
        title: "แดชบอร์ดสตูดิโอ",
        subtitle: "ภาพรวมโปรเจกต์ สถานะความพร้อมของระบบ และทางลัดเข้าสู่เครื่องมือสร้างวิดีโอ",
        quickActions: "ทางลัดการทำงาน",
        recentProjects: "โปรเจกต์ล่าสุดในเครื่อง",
        recentProjectsDesc: "จัดเก็บข้อมูลแบบทำงานในเครื่องก่อน (IndexedDB / Dexie.js)",
        systemReadiness: "สถานะความพร้อมของระบบ",
        systemReadinessDesc: "ตรวจสอบสถานะเครื่องมือในเครื่องและผู้ให้บริการคลาวด์",
        newProjectTitle: "สร้างโปรเจกต์วิดีโอใหม่",
        newProjectDesc: "บันทึกข้อมูลโปรเจกต์ลงฐานข้อมูลในเครื่องทันทีโดยไม่ต้องใช้คีย์คลาวด์",
        localDbLabel: "ฐานข้อมูลในเครื่อง (IndexedDB)",
        cloudProvidersLabel: "ผู้ให้บริการคลาวด์ (fal.ai / Gemini)",
        personalModeLabel: "โหมดส่วนบุคคล (เก็บคีย์ฝั่งเซิร์ฟเวอร์)",
      },
      studio: {
        title: "สตูดิโอวิดีโอ",
        subtitle: "สร้างวิดีโอจากข้อความ (Text-to-Video) และจากภาพ (Image-to-Video)",
        notice:
          "หน้าโครงสร้างหลักพร้อมนำทางแล้ว — ระบบอัปโหลดภาพ พรีวิว พรีเซ็ตสไตล์ และตัวแก้ไขพรอมต์ไทย/อังกฤษจะเปิดใช้งานในระยะที่ 2",
      },
      motion: {
        title: "ควบคุมการเคลื่อนไหว",
        subtitle: "กำหนดการเคลื่อนไหวกล้อง ตัวละคร แสง บรรยากาศ และตัวสร้างพรอมต์แบบมีโครงสร้าง",
        notice:
          "แผงควบคุมกล้องภาษาไทยที่แปลงเป็นคำสั่งภาษาอังกฤษสำหรับ AI และตัวสร้างพรอมต์ 10 ส่วน จะเปิดใช้งานในระยะที่ 3",
      },
      audio: {
        title: "ห้องเสียง",
        subtitle: "จัดการเสียงบรรยากาศ เอฟเฟกต์เสียง ดนตรีประกอบ เสียงพากย์ และการมิกซ์ด้วย FFmpeg",
        notice:
          "ไทม์ไลน์เสียง การปรับระดับเสียง เฟดเข้า/ออก และการประมวลผลผ่าน FFmpeg ในเครื่องจะเปิดใช้งานในระยะที่ 5",
      },
      editor: {
        title: "ตัดต่อวิดีโอ",
        subtitle: "ไทม์ไลน์ตัดต่อหลายคลิป จัดเรียงฉาก ตัดแต่ง และส่งออกไฟล์ MP4 (H.264)",
        notice:
          "ไทม์ไลน์ตัดต่อวิดีโอหลายคลิปและการส่งออกไฟล์ MP4 จะเปิดใช้งานในระยะที่ 6",
      },
      library: {
        title: "คลังผลงาน",
        subtitle: "จัดการโปรเจกต์ ภาพต้นฉบับ วิดีโอที่สร้าง ไฟล์เสียง และภาพปก",
        notice:
          "ระบบจัดการไฟล์สื่อเต็มรูปแบบ การส่งออก/นำเข้าโปรเจกต์ และโฟลเดอร์จัดเก็บใน Windows จะเปิดใช้งานในระยะที่ 6",
        localProjectsTitle: "โปรเจกต์ทั้งหมดในเครื่อง",
        quickProjectPlaceholder: "ระบุชื่อโปรเจกต์ใหม่...",
      },
      models: {
        title: "ศูนย์โมเดล",
        subtitle: "จัดการผู้ให้บริการ fal.ai และ Gemini ตรวจสอบความสามารถโมเดลและประมาณการค่าใช้จ่าย",
        notice:
          "ตัวเชื่อมต่อผู้ให้บริการ fal.ai และ Gemini ทะเบียนความสามารถโมเดล และตัวเลือกโมเดลอัตโนมัติ (Model Router) จะเปิดใช้งานในระยะที่ 4",
      },
      settings: {
        title: "ตั้งค่าระบบ",
        subtitle: "กำหนดภาษา โปรไฟล์คุณภาพ เส้นทางจัดเก็บไฟล์ในเครื่อง และเส้นทาง FFmpeg",
        preferencesTitle: "ค่าเริ่มต้นของสตูดิโอ",
        preferencesDesc: "การตั้งค่าทั้งหมดจะถูกบันทึกไว้ในฐานข้อมูลในเครื่อง (IndexedDB)",
        languageLabel: "ภาษาของอินเทอร์เฟซ",
        qualityProfileLabel: "โปรไฟล์คุณภาพเริ่มต้น",
        defaultAspectRatioLabel: "อัตราส่วนภาพเริ่มต้น",
        localStoragePathLabel: "โฟลเดอร์จัดเก็บโปรเจกต์บน Windows",
        ffmpegPathLabel: "เส้นทางไฟล์ FFmpeg (กรณีไม่ได้ติดตั้งใน PATH)",
        securityNoteTitle: "ความปลอดภัยของคีย์เชื่อมต่อ (API Key)",
        securityNoteBody:
          "คีย์สำหรับ fal.ai และ Gemini ต้องกำหนดผ่านไฟล์ .env.local ฝั่งเซิร์ฟเวอร์ (หรือคลังข้อมูลปลอดภัยของ Tauri) เท่านั้น ระบบจะไม่ส่งคีย์ไปยังเบราว์เซอร์โดยเด็ดขาด",
      },
    },
  },
};
