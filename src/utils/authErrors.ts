export function getAuthErrorMessage(err: unknown): string {
  const code =
    err && typeof err === 'object' && 'code' in err
      ? String((err as { code?: unknown }).code)
      : '';

  switch (code) {
    case 'auth/invalid-credential':
    case 'auth/wrong-password':
    case 'auth/user-not-found':
      return 'อีเมลหรือรหัสผ่านไม่ถูกต้อง กรุณาตรวจสอบอีกครั้ง';
    case 'auth/email-already-in-use':
      return 'อีเมลนี้ถูกใช้งานแล้ว กรุณาเข้าสู่ระบบแทนหรือใช้อีเมลอื่น';
    case 'auth/weak-password':
      return 'รหัสผ่านต้องมีอย่างน้อย 6 ตัวอักษร';
    case 'auth/invalid-email':
      return 'รูปแบบอีเมลไม่ถูกต้อง';
    case 'auth/too-many-requests':
      return 'มีการพยายามเข้าสู่ระบบหลายครั้งเกินไป กรุณารอสักครู่แล้วลองใหม่';
    case 'auth/user-disabled':
      return 'บัญชีนี้ถูกระงับการใช้งานชั่วคราว';
    case 'auth/operation-not-allowed':
      return 'ผู้ให้บริการเข้าสู่ระบบนี้ยังไม่ถูกเปิดใช้งานใน Firebase Console';
    case 'auth/popup-blocked':
      return 'เบราว์เซอร์บล็อกหน้าต่างป๊อปอัป กรุณาอนุญาตป๊อปอัปแล้วลองอีกครั้ง';
    case 'auth/network-request-failed':
      return 'ไม่สามารถเชื่อมต่อเครือข่ายได้ กรุณาตรวจสอบอินเทอร์เน็ต';
    default:
      return 'ดำเนินการไม่สำเร็จ กรุณาลองใหม่อีกครั้ง';
  }
}

export function getStorageErrorMessage(err: unknown): string {
  const code =
    err && typeof err === 'object' && 'code' in err
      ? String((err as { code?: unknown }).code)
      : '';

  switch (code) {
    case 'storage/unauthorized':
      return 'ไม่มีสิทธิ์อัปโหลดไฟล์ กรุณาตรวจสอบกฎความปลอดภัยของ Firebase Storage (ไฟล์ storage.rules)';
    case 'storage/bucket-not-found':
      return 'ไม่พบ Firebase Storage Bucket กรุณาเปิดใช้งาน Storage ใน Firebase Console';
    case 'storage/canceled':
      return 'ยกเลิกการอัปโหลดไฟล์แล้ว';
    case 'storage/quota-exceeded':
      return 'พื้นที่จัดเก็บ Firebase Storage เต็มชั่วคราว';
    case 'storage/retry-limit-exceeded':
      return 'อัปโหลดไฟล์ไม่สำเร็จเนื่องจากการเชื่อมต่อขาดหาย กรุณาลองใหม่';
    default:
      if (err instanceof Error && err.message.length < 140) {
        return err.message;
      }
      return 'ไม่สามารถอัปโหลดไฟล์ไปยัง Firebase Storage ได้ กรุณาลองอีกครั้ง';
  }
}
