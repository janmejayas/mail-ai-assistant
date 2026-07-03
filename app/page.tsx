import { cookies } from "next/headers";
import LoginScreen from "@/components/LoginScreen";
import MailApp from "@/components/MailApp";

export default function Home() {
  const hasSession = !!cookies().get("mail_session")?.value;

  if (!hasSession) {
    return <LoginScreen />;
  }

  return <MailApp />;
}
