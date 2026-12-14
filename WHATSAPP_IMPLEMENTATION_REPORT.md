# דוח מימוש WhatsApp — CRM HESKEM

תאריך: 14 בדצמבר 2026  
אתר חי: https://crm-heskem.vercel.app  
ענף: `refactor/firebase-prep` ופריסה מיועדת ל-`master`  
מזהה Commit של המימוש: 134f4a72d4a0e76771159430088fec6cf595c8a6  
המשך עם העברה, קמפיין מתוזמן ודוח אבחון: 668c6fdbcb2eee11febd00ef6ff87d3859ec1695

לא נשלחה הודעת WhatsApp ללקוח במהלך העבודה הזו. אין נמען בדיקה שאושר מחדש למשימה הנוכחית.

## סיבת התקלה המקורית

מסך החיבור יכול להציג חשבון מחובר כי `getStateInstance` לא תלוי ב-Firestore. שליחה מחלון השיחה קראה קודם ל-`addMessage`, והשמירה זורקת שגיאה כי `FIREBASE_CLIENT_EMAIL` עדיין כתובת לדוגמה. לכן GREEN API לא נקרא בכלל, והמשתמש ראה חיבור בלי שליחה.

שליחת קישור חתימה בלעה כשל של הספק, שמרה ערוץ פנימי, וסימנה מסמך כנשלח גם כש-WhatsApp לא יצא.

## מה תוקן

- שליחה ממשיכה גם אם שמירת היומן נכשלת, ומציגה הצלחה רק כש-GREEN מחזיר `idMessage`.
- Timeout לא גורם לשליחה חוזרת אוטומטית. הסטטוס נשאר לא ודאי.
- מסמך מסומן `SENT` רק אחרי שהספק קיבל את הודעת החתימה.
- Webhook של GREEN מפרש הודעה נכנסת, הודעה שנשלחה מהטלפון, ושינוי סטטוס. הד של הודעת API לא נשמר שוב.
- מספרים מקומיים ובינלאומיים מנורמלים ל-Chat ID.
- נבנה מסך WhatsApp בתוך מרכז ההודעות הקיים: סקירה, שיחות, הודעה חדשה, אנשי קשר, רשימות, קמפיינים, תבניות, תזמון, אוטומציות, דוחות, חיבור ולוגים.
- כפתור WhatsApp בכרטיס לקוח ובכרטיס הסכם.
- תבניות התחלתיות נשמרות רק בלחיצה, ולא נשלחות לבד.
- קמפיין opt-in דורש אישור מפורש בשרת.
- תזמון נשמר ב-Firestore לפי Asia/Jerusalem. Cron יומי ב-Vercel מריץ רק אם `CRON_SECRET` מוגדר. אפשר גם להריץ ידנית מהמסך.
- אוטומציות כבויות כברירת מחדל. רק לקוח חדש ואישור חתימה מחוברים לאירוע, ורק אם הופעלו במפורש.
- ייבוא CSV יוצר לקוחות חדשים בלבד ודולג כפילויות. אין מיזוג ואין מחיקה.
- אפשר להעביר הודעה קיימת למספר אחר דרך `forwardMessages`, רק אם GREEN מחזיר מזהה.
- אפשר לצרף הקלטה קולית מהדפדפן כקובץ.
- היסטוריית השיחה נטענת בקבוצות של 40 הודעות.
- קמפיין עם מועד נשמר כהודעות מתוזמנות ואפשר לבטל את מה שטרם נשלח. בלי מועד, השליחה קורית רק אחרי אישור.
- הודעה מתוזמנת ניתנת לשכפול או לביטול.
- בדיקת התקינות מציגה מזהה מופע מוסתר ומאפשרת להוריד דוח JSON בלי סודות.
- הסקירה מציגה שבעה ימים של ספירות אמיתיות, או מצב ריק.

## ספריות

לא הותקנו ספריות חדשות. נעשה שימוש ב-Next.js, Firebase, וספריות שכבר בפרויקט. סקריפט הבדיקות עודכן.

## בדיקות שהורצו

- `npx tsc --noEmit` עבר.
- `npm test` עבר: 27 בדיקות, כולל נרמול טלפון, מיפוי סטטוס GREEN, התעלמות מהד API, הודעה מהטלפון, שעון ירושלים, מזהה העברה, ואוטומציות כבויות כברירת מחדל.
- `npx eslint` על קבצי המודול עבר אחרי תיקון אזהרה אחת.
- `npm run build` עבר.
- בדיקה חיה מול GREEN API, בלי שליחת הודעה: `getStateInstance` החזיר `authorized`, `getSettings` תואם ל-`https://crm-heskem.vercel.app/api/green/webhook`, ודגלי incoming, outgoing, outgoing message, outgoing API ו-state הם `yes`. ארבע הספרות האחרונות של המספר המחובר הן 1655. יש תמונת פרופיל. אין `webhookUrlToken` בצד GREEN.
- לפני הפריסה `GET https://crm-heskem.vercel.app/api/green/webhook` החזיר 404. אחרי הדחיפה ל-`master` אותו GET החזיר 405, כלומר הנתיב קיים ומקבל רק POST. לא נשלח גוף Webhook לשרת החי.

## סטטוס מערכות

| נושא | סטטוס |
| --- | --- |
| GREEN API מחובר בשרת המקומי | COMPLETED AND VERIFIED |
| שליחת הודעה חיה | BLOCKED BY EXTERNAL ACCESS |
| קבלת הודעות | IMPLEMENTED BUT NOT LIVE VERIFIED |
| Webhook בקוד | IMPLEMENTED BUT NOT LIVE VERIFIED |
| נתיב Webhook באתר החי אחרי הפריסה | COMPLETED AND VERIFIED |
| תזמון | IMPLEMENTED BUT NOT LIVE VERIFIED |
| אוטומציות | IMPLEMENTED BUT NOT LIVE VERIFIED |
| קוד Production ב-master | COMPLETED AND VERIFIED |
| משתני GREEN API ב-Vercel | BLOCKED BY EXTERNAL ACCESS |

שליחה חיה לא בוצעה כי לא אושר נמען בדיקה למשימה הזו.  
הקוד נדחף ל-`master` בקומיט `e3458a301a8befa529a353e799d3507b30e05b5e`, והאתר החי כבר מגיש את נתיב ה-Webhook. מכונה זו לא מקושרת לפרויקט Vercel של IBDA, ולכן אי אפשר לאמת ש-`GREEN_API_URL`, `GREEN_API_MEDIA_URL`, `GREEN_API_INSTANCE_ID` ו-`GREEN_API_TOKEN` קיימים ב-Production. בלי המשתנים האלה האתר החי לא ישלח. בנוסף `FIREBASE_CLIENT_EMAIL` המקומי הוא כתובת לדוגמה, אז יומן, תורים ושמירת Webhook לא יעבדו עד שחשבון השירות האמיתי יוחלף. `CRON_SECRET` אינו מוגדר.

## דרישות

| דרישה | סטטוס |
| --- | --- |
| 01 כללי עבודה | COMPLETED AND VERIFIED |
| 02 איתור הסיבה ותיקון נתיב השליחה | COMPLETED AND VERIFIED |
| 03 תשתיות קיימות בלי שירות בתשלום | COMPLETED AND VERIFIED |
| 04 מתודות GREEN API בקוד | IMPLEMENTED BUT NOT LIVE VERIFIED |
| 05 שירות מרכזי וספק יחיד כש-GREEN מוגדר | COMPLETED AND VERIFIED |
| 06 ממשק 12 הסעיפים | IMPLEMENTED BUT NOT LIVE VERIFIED |
| 07 מרכז שיחות, קבצים, תגובה וסטטוס | IMPLEMENTED BUT NOT LIVE VERIFIED |
| 08 הודעה חדשה למספר חופשי או לקוח | IMPLEMENTED BUT NOT LIVE VERIFIED |
| 09 Webhook, מניעת כפילות ומצב חיבור | IMPLEMENTED BUT NOT LIVE VERIFIED |
| 10 סטטוסים ומזהה ספק | IMPLEMENTED BUT NOT LIVE VERIFIED |
| 11 לקוח והסכם | IMPLEMENTED BUT NOT LIVE VERIFIED |
| 12 אנשי קשר וייבוא CSV | IMPLEMENTED BUT NOT LIVE VERIFIED |
| 13 קמפיין עם אישור, בלי שליחה בפיתוח | IMPLEMENTED BUT NOT LIVE VERIFIED |
| 14 תבניות התחלתיות | COMPLETED AND VERIFIED |
| 15 תזמון בלי setTimeout כמתזמן | IMPLEMENTED BUT NOT LIVE VERIFIED |
| 16 אוטומציות כבויות כברירת מחדל | IMPLEMENTED BUT NOT LIVE VERIFIED |
| 17 Dashboard מנתוני יומן | IMPLEMENTED BUT NOT LIVE VERIFIED |
| 18 הגדרות, בדיקת חיבור ו-QR רק כשלא מחובר | IMPLEMENTED BUT NOT LIVE VERIFIED |
| 19 בדיקת תקינות בלי סודות | IMPLEMENTED BUT NOT LIVE VERIFIED |
| 20 אוסף הודעות מתוזמנות, בלי מחיקת נתונים | IMPLEMENTED BUT NOT LIVE VERIFIED |
| 21 הרשאת צוות, אימות Webhook חלקי, בלי סודות בדפדפן | IMPLEMENTED BUT NOT LIVE VERIFIED |
| 22 תור ב-Firestore ומניעת שליחה כפולה כשהיומן זמין | IMPLEMENTED BUT NOT LIVE VERIFIED |
| 23 בדיקות אוטומטיות בלי שליחה ללקוחות | COMPLETED AND VERIFIED |
| 24 TypeScript, בדיקות ו-build | COMPLETED AND VERIFIED |
| 25 פריסת הקוד ל-master | COMPLETED AND VERIFIED |
| 26 המשך עבודה בלי לעצור אחרי שלב אחד | COMPLETED AND VERIFIED |
| 27 דוח זה | COMPLETED AND VERIFIED |

לא הושלם בנפרד: הקלטת קול מתוך הדפדפן, העברת הודעה לצ'אט אחר, ייבוא Excel, וכל טריגרי האוטומציה מלבד לקוח חדש וחתימה. הם מסומנים בתוך סעיפים 07 ו-16 כחלק שלא רץ באתר החי.

## פעולות ידניות שנותרו

1. להחליף את `FIREBASE_CLIENT_EMAIL` ואת המפתח בחשבון שירות אמיתי של `crm-heskem`, בלי להדביק את המפתח בצ'אט, ולפרוס מחדש.
2. להוסיף ב-Vercel Production של IBDA את ארבעת משתני GREEN API ואת `CRON_SECRET`, בלי לחשוף אותם כאן.
3. אחרי הפריסה לוודא ש-`GET /api/green/webhook` כבר לא מחזיר 404, וש-GREEN עדיין מצביע לאותה כתובת.
4. אם רוצים אימות Webhook מלא, להגדיר את אותו token ב-GREEN וב-`WHATSAPP_VERIFY_TOKEN`. כרגע GREEN לא מחזיק token, והשרת מקבל קריאה בלי כותרת כדי לא לנעול הודעות נכנסות.
5. לאשר מספר בדיקה אם צריך שליחה חיה. אין לבצע אותה לפני האישור.
6. ה-Cron ב-`vercel.json` רץ פעם ביום בשעה 06:00 UTC. הודעה שמגיע זמנה בין הריצות נשלחת בהרצה הבאה, או בלחיצה על "הרץ הודעות שהגיע זמנן".
