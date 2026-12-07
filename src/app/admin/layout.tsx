import AdminSidebar from "@/components/admin/AdminSidebar";

export default function AdminLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <div className="flex min-h-screen bg-slate-50">
      <AdminSidebar />

      <div className="flex-1 min-w-0 md:ml-64">
        <div className="px-4 pt-24 pb-28 md:px-8 md:pt-28 md:pb-12">
          {children}
        </div>
      </div>
    </div>
  );
}