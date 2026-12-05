import { CalendarPageContent } from "@/app/calendar/page";

export default async function MobileCalendarPage() {
  return await CalendarPageContent({ mobile: true });
}
