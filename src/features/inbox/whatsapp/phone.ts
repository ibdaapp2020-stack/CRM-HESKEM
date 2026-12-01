/** Turns a local or international phone number into digits for GREEN API. */
export function toInternationalPhone(input: string) {
  let digits = input.replace(/\D/g, "");
  if (digits.startsWith("00")) digits = digits.slice(2);
  if (digits.startsWith("0")) digits = `972${digits.slice(1)}`;
  if (digits.length < 10 || digits.length > 15) {
    throw new Error("מספר הטלפון צריך להיות בפורמט בינלאומי, למשל 9725XXXXXXXX");
  }
  return digits;
}

export function toWhatsAppChatId(input: string) {
  return `${toInternationalPhone(input)}@c.us`;
}
