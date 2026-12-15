import { redirect } from "next/navigation";
import { getSession } from "@/lib/auth";
import AdminSidebar from "../_components/AdminSidebar";

export default async function DashboardLayout({ children }: { children: React.ReactNode }) {
  // Вторая проверка сессии после middleware: страницы админки не отдаются без действующей куки
  if (!(await getSession())) redirect("/admin/login");
  return (
    <div className="flex min-h-screen bg-[#0E0E0E]">
      <AdminSidebar />
      <div className="flex-1 ml-[260px]">
        <main className="p-6">{children}</main>
      </div>
    </div>
  );
}
