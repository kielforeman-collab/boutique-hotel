import { supabase } from "@/lib/supabase";

/**
 * Room mutations (create/delete) live in src/lib/services/adminRoomAction.ts (admin-verified Server Actions).
 */

/**
 * دالة لجلب كل الغرف من قاعدة البيانات
 * مرتبة من الأحدث للأقدم
 */
export const getAllRooms = async () => {
  try {
    const { data, error } = await supabase
      .from('rooms')
      .select('*')
      .order('created_at', { ascending: false });

    if (error) throw error;
    return data;
  } catch (error) {
    console.error("Error fetching all rooms:", error);
    throw error;
  }
};
// ضيف دي في ملف roomService.ts
export const getRoomById = async (id: string) => {
  try {
    const { data, error } = await supabase
      .from('rooms')
      .select('*')
      .eq('id', id)
      .single(); // هاتي سجل واحد بس

    if (error) throw error;
    return data;
  } catch (error) {
    console.error("Error fetching room details:", error);
    return null;
  }
};
/**
 * دالة لجلب الغرف المميزة فقط (Featured)
 * بنستخدمها عشان نعرضها في سيكشن خاص في الصفحة الرئيسية
 */
export const getFeaturedRooms = async () => {
  try {
    const { data, error } = await supabase
      .from('rooms')
      .select('*')
      .eq('is_featured', true) // الفلترة هنا
      .order('created_at', { ascending: false });

    if (error) throw error;
    return data;
  } catch (error) {
    console.error("Error fetching featured rooms:", error);
    throw error;
  }
};