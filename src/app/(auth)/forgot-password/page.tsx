import Link from "next/link";
import { AuthCard } from "@/components/auth/auth-card";
import { ForgotPasswordForm } from "@/components/auth/auth-forms";

export const metadata = { title: "パスワードの再設定" };

export default function ForgotPasswordPage() {
  return (
    <AuthCard
      title="パスワードの再設定"
      description="グループのメンバーが出した再設定コードで、新しいパスワードを決められます。"
      footer={
        <Link href="/login" className="font-bold text-brand-700 hover:underline">
          ログインに戻る
        </Link>
      }
    >
      <ForgotPasswordForm />
    </AuthCard>
  );
}
