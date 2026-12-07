"use client";

import { useEffect, useState } from 'react';
import Link from 'next/link';
import Image from 'next/image';
import { getAllRooms } from '@/lib/services/roomService';
import {
  deleteAdminRoom,
  updateAdminRoom,
  updateRoomConnections,
} from '@/lib/services/adminRoomAction';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import {
  Plus,
  Trash2,
  Loader2,
  Hotel,
  AlertCircle,
  Link2,
  Pencil,
  Save,
  Star,
  UploadCloud,
  X,
} from 'lucide-react';

interface ConnectedRoomSummary {
  id: string;
  name: string;
  connection_note: string;
}

interface Room {
  id: string;
  name: string;
  description?: string;
  price_per_night: number;
  category: string;
  capacity?: number;
  is_featured?: boolean;
  image_url: string;
  connected_rooms?: ConnectedRoomSummary[];
}

export default function AdminRoomsPage() {
  const [rooms, setRooms] = useState<Room[]>([]);
  const [loading, setLoading] = useState(true);

  // Adjoining suites modal state
  const [editingLinksFor, setEditingLinksFor] = useState<Room | null>(null);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [connectionNote, setConnectionNote] = useState(
    'Connecting interior door'
  );
  const [savingLinks, setSavingLinks] = useState(false);

  // Edit room modal state
  const [editingRoom, setEditingRoom] = useState<Room | null>(null);
  const [editName, setEditName] = useState('');
  const [editDescription, setEditDescription] = useState('');
  const [editPrice, setEditPrice] = useState('');
  const [editCategory, setEditCategory] = useState('Luxury');
  const [editCapacity, setEditCapacity] = useState(2);
  const [editFeatured, setEditFeatured] = useState(false);
  const [editImageFile, setEditImageFile] = useState<File | null>(null);
  const [editImagePreview, setEditImagePreview] = useState<string>('');
  const [savingRoom, setSavingRoom] = useState(false);

  const reloadRooms = async () => {
    const data = await getAllRooms();
    if (Array.isArray(data)) {
      setRooms(data as Room[]);
    }
  };

  useEffect(() => {
    let active = true;
    async function loadRooms() {
      try {
        const data = await getAllRooms();
        if (active && Array.isArray(data)) {
          setRooms(data as Room[]);
        }
      } finally {
        if (active) setLoading(false);
      }
    }
    void loadRooms();
    return () => {
      active = false;
    };
  }, []);

  const openEditModal = (room: Room) => {
    setEditingRoom(room);
    setEditName(room.name);
    setEditDescription(room.description || '');
    setEditPrice(String(room.price_per_night));
    setEditCategory(room.category || 'Luxury');
    setEditCapacity(Number(room.capacity || 2));
    setEditFeatured(Boolean(room.is_featured));
    setEditImageFile(null);
    setEditImagePreview(room.image_url || '');
  };

  const handleEditImageChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      setEditImageFile(file);
      setEditImagePreview(URL.createObjectURL(file));
    }
  };

  const handleSaveRoomEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingRoom) return;

    try {
      setSavingRoom(true);
      const payload = new FormData();
      payload.set('id', editingRoom.id);
      payload.set('name', editName);
      payload.set('description', editDescription);
      payload.set('price_per_night', editPrice);
      payload.set('category', editCategory);
      payload.set('capacity', String(editCapacity));
      payload.set('is_featured', String(editFeatured));
      if (editImageFile) {
        payload.set('image', editImageFile);
      }

      const res = await updateAdminRoom(payload);
      if (!res.success) {
        toast.error(res.error || 'Could not update suite.');
        return;
      }

      await reloadRooms();
      toast.success('Suite updated successfully.');
      setEditingRoom(null);
    } finally {
      setSavingRoom(false);
    }
  };

  const openConnectionsModal = (room: Room) => {
    setEditingLinksFor(room);
    setSelectedIds((room.connected_rooms ?? []).map((c) => c.id));
    setConnectionNote(
      room.connected_rooms?.[0]?.connection_note || 'Connecting interior door'
    );
  };

  const toggleConnectedRoom = (targetId: string) => {
    setSelectedIds((prev) =>
      prev.includes(targetId)
        ? prev.filter((id) => id !== targetId)
        : [...prev, targetId]
    );
  };

  const handleSaveConnections = async () => {
    if (!editingLinksFor) return;
    try {
      setSavingLinks(true);
      const res = await updateRoomConnections({
        roomId: editingLinksFor.id,
        connectedRoomIds: selectedIds,
        connectionNote,
      });
      if (!res.success) {
        toast.error(res.error || 'Could not save adjoining suites.');
        return;
      }
      await reloadRooms();
      toast.success('Adjoining suites updated.');
      setEditingLinksFor(null);
    } finally {
      setSavingLinks(false);
    }
  };

  const handleDelete = async (room: Room) => {
    if (!confirm(`Are you sure you want to permanently delete: ${room.name}?`)) return;

    try {
      const result = await deleteAdminRoom(room.id);

      if (!result.success) {
        toast.error(result.error || "Could not delete suite.");
        return;
      }

      setRooms((prev) => prev.filter((r) => r.id !== room.id));
      toast.success("Property removed successfully!");
    } catch {
      toast.error("An unexpected error occurred.");
    }
  };

  return (
    <div className="min-h-screen bg-gray-50/50 px-4 pt-15 pb-10 md:px-8 lg:px-12">
      {/* Header - متجاوب تماماً */}
      <div className="mb-10 flex flex-col gap-6 md:flex-row md:items-center md:justify-between">
        <div >
          <h1 className="text-3xl md:text-4xl font-extrabold tracking-tight text-gray-900 flex items-center gap-3">
            <Hotel className="h-8 w-8 md:h-10 md:w-10 text-black" />
            Inventory
          </h1>
          <p className="mt-2 text-sm text-gray-500 font-medium">
            Manage suites, nightly CAD rates, and adjoining/connecting room links
          </p>
        </div>

        <Link href="/admin/rooms/add" className="w-full md:w-auto">
          <Button className="w-full md:w-auto bg-black hover:bg-zinc-800 text-white px-8 py-6 rounded-2xl font-bold shadow-xl transition-all flex items-center justify-center gap-2">
            <Plus className="h-5 w-5" /> Add New Room
          </Button>
        </Link>
      </div>

      {/* Table Container - مع خاصية السكرول للموبايل */}
      <div className="overflow-hidden rounded-[1.5rem] md:rounded-[2rem] border border-gray-200 bg-white shadow-xl">
        
        {loading ? (
          <div className="flex h-80 flex-col items-center justify-center gap-4">
            <Loader2 className="h-10 w-10 animate-spin text-gray-400" />
            <p className="text-sm font-bold text-gray-400 uppercase tracking-widest text-center px-4">Updating Database...</p>
          </div>
        ) : rooms.length === 0 ? (
          <div className="flex h-80 flex-col items-center justify-center gap-4 text-gray-400 p-6 text-center">
            <AlertCircle className="h-16 w-16 opacity-20" />
            <p className="text-xl font-light">No rooms found in your inventory.</p>
            <Link href="/admin/rooms/add">
              <Button variant="outline" className="mt-2 rounded-xl border-2">Add First Property</Button>
            </Link>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="min-w-full divide-y divide-gray-100">
              <thead className="bg-gray-50/50">
                <tr>
                  <th className="px-6 py-5 text-left text-[10px] font-black uppercase tracking-[0.2em] text-gray-400">Property Details</th>
                  <th className="hidden sm:table-cell px-6 py-5 text-left text-[10px] font-black uppercase tracking-[0.2em] text-gray-400">Type &amp; Adjoining</th>
                  <th className="px-6 py-5 text-right text-[10px] font-black uppercase tracking-[0.2em] text-gray-400">Rate</th>
                  <th className="px-6 py-5 text-right text-[10px] font-black uppercase tracking-[0.2em] text-gray-400">Actions</th>
                </tr>
              </thead>
              
              <tbody className="divide-y divide-gray-50 bg-white">
                {rooms.map((room) => (
                  <tr key={room.id} className="group hover:bg-gray-50/50 transition-all duration-200">
                    <td className="px-6 py-6">
                      <div className="flex items-center gap-4">
                        <div className="relative h-12 w-12 md:h-16 md:w-16 flex-shrink-0 overflow-hidden rounded-xl md:rounded-2xl shadow-md border border-gray-100">
                          <Image
                            src={room.image_url || '/placeholder-room.jpg'}
                            alt={room.name}
                            fill
                            // هنا حل مشكلة التحذير - بنعرفه إن الصورة صغيرة
                            sizes="(max-width: 768px) 48px, 64px"
                            className="object-cover transition-transform duration-500 group-hover:scale-110"
                            priority={false}
                          />
                        </div>
                        <div className="max-w-[140px] md:max-w-none truncate">
                          <div className="text-sm md:text-lg font-bold text-gray-900 leading-tight mb-1 truncate">{room.name}</div>
                          <div className="text-[9px] font-mono text-gray-400 uppercase">ID: {room.id.slice(0, 8)}</div>
                        </div>
                      </div>
                    </td>

                    {/* التصنيف يختفي في الشاشات الصغيرة جداً */}
                    <td className="hidden sm:table-cell px-6 py-6">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="inline-flex items-center rounded-lg bg-zinc-100 px-3 py-1 text-[10px] font-bold uppercase text-zinc-600 border border-zinc-200">
                          {room.category}
                        </span>
                        {(room.connected_rooms ?? []).map((conn) => (
                          <span
                            key={conn.id}
                            className="inline-flex items-center gap-1 rounded-lg bg-amber-50 px-2.5 py-1 text-[10px] font-bold text-amber-800 border border-amber-200"
                            title={conn.connection_note}
                          >
                            <Link2 className="h-3 w-3" />
                            {conn.name}
                          </span>
                        ))}
                      </div>
                    </td>

                    <td className="px-6 py-6 text-right">
                      <div className="flex flex-col items-end">
                        <span className="text-base md:text-xl font-black text-gray-900">CA${room.price_per_night}</span>
                        <span className="hidden md:inline text-[9px] font-bold text-gray-400 uppercase">Per Night</span>
                      </div>
                    </td>

                    <td className="px-6 py-6 text-right">
                      <div className="inline-flex items-center justify-end gap-2">
                        <button
                          onClick={() => openEditModal(room)}
                          className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-slate-100 p-2.5 md:px-4 md:py-2.5 text-xs font-bold text-slate-800 hover:bg-slate-900 hover:text-white transition-all duration-200 border border-slate-200 shadow-sm"
                          title="Edit Suite"
                        >
                          <Pencil className="h-4 w-4" />
                          <span className="hidden lg:inline">Edit</span>
                        </button>
                        <button
                          onClick={() => openConnectionsModal(room)}
                          className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-amber-50 p-2.5 md:px-4 md:py-2.5 text-xs font-bold text-amber-800 hover:bg-amber-600 hover:text-white transition-all duration-200 border border-amber-200 shadow-sm"
                          title="Manage Adjoining Suites"
                        >
                          <Link2 className="h-4 w-4" />
                          <span className="hidden lg:inline">Adjoining</span>
                        </button>
                        <button
                          onClick={() => handleDelete(room)}
                          className="inline-flex items-center justify-center gap-2 rounded-xl bg-red-50 p-2.5 md:px-4 md:py-2.5 text-xs font-bold text-red-600 hover:bg-red-600 hover:text-white transition-all duration-300 border border-red-100 shadow-sm"
                          title="Delete Room"
                        >
                          <Trash2 className="h-4 w-4" />
                          <span className="hidden lg:inline">Delete</span>
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Adjoining / Connected Suites Modal */}
      {editingLinksFor && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 backdrop-blur-sm p-4">
          <div className="w-full max-w-lg rounded-3xl bg-white p-6 md:p-8 shadow-2xl border border-slate-200 space-y-5">
            <div className="flex items-start justify-between gap-4">
              <div>
                <p className="text-[10px] font-black uppercase tracking-widest text-amber-600">
                  Connected Suites
                </p>
                <h2 className="text-xl font-black text-slate-900 mt-0.5">
                  {editingLinksFor.name}
                </h2>
                <p className="text-xs text-slate-500 mt-1">
                  Select suites physically connected to this room. Links are saved symmetrically.
                </p>
              </div>
              <button
                onClick={() => setEditingLinksFor(null)}
                className="p-2 rounded-xl text-slate-400 hover:text-slate-900 hover:bg-slate-100"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="space-y-2 max-h-60 overflow-y-auto pr-1">
              {rooms
                .filter((r) => r.id !== editingLinksFor.id)
                .map((candidate) => {
                  const checked = selectedIds.includes(candidate.id);
                  return (
                    <label
                      key={candidate.id}
                      className={`flex items-center justify-between p-3.5 rounded-2xl border cursor-pointer transition-all ${
                        checked
                          ? 'bg-amber-50 border-amber-300'
                          : 'bg-slate-50 border-slate-200 hover:bg-slate-100'
                      }`}
                    >
                      <div>
                        <p className="text-sm font-bold text-slate-900">
                          {candidate.name}
                        </p>
                        <p className="text-xs text-slate-500">
                          {candidate.category} · CA${candidate.price_per_night}/night
                        </p>
                      </div>
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() => toggleConnectedRoom(candidate.id)}
                        className="h-5 w-5 accent-amber-600"
                      />
                    </label>
                  );
                })}
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-bold text-slate-700">
                Connection Note
              </label>
              <input
                type="text"
                value={connectionNote}
                onChange={(e) => setConnectionNote(e.target.value)}
                placeholder="Connecting interior door"
                className="w-full px-4 py-2.5 rounded-xl border border-slate-200 bg-slate-50 text-sm outline-none focus:ring-2 focus:ring-amber-500"
              />
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <Button
                type="button"
                variant="outline"
                onClick={() => setEditingLinksFor(null)}
                className="rounded-xl"
              >
                Cancel
              </Button>
              <Button
                type="button"
                onClick={handleSaveConnections}
                disabled={savingLinks}
                className="rounded-xl bg-slate-900 hover:bg-amber-600 text-white font-bold"
              >
                {savingLinks ? (
                  <Loader2 className="h-4 w-4 animate-spin mr-2" />
                ) : (
                  <Link2 className="h-4 w-4 mr-2" />
                )}
                Save Links
              </Button>
            </div>
          </div>
        </div>
      )}

      {/* Edit Suite Modal */}
      {editingRoom && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 backdrop-blur-sm p-4 overflow-y-auto">
          <form
            onSubmit={handleSaveRoomEdit}
            className="w-full max-w-2xl rounded-3xl bg-white p-6 md:p-8 shadow-2xl border border-slate-200 space-y-5 my-auto"
          >
            <div className="flex items-start justify-between gap-4">
              <div>
                <p className="text-[10px] font-black uppercase tracking-widest text-amber-600">
                  Edit Suite Details
                </p>
                <h2 className="text-xl font-black text-slate-900 mt-0.5">
                  {editingRoom.name}
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setEditingRoom(null)}
                className="p-2 rounded-xl text-slate-400 hover:text-slate-900 hover:bg-slate-100"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="space-y-1.5">
                <label className="text-xs font-bold text-slate-700">
                  Suite Name *
                </label>
                <input
                  type="text"
                  required
                  value={editName}
                  onChange={(e) => setEditName(e.target.value)}
                  className="w-full px-4 py-2.5 rounded-xl border border-slate-200 bg-slate-50 text-sm font-semibold outline-none focus:ring-2 focus:ring-amber-500"
                />
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-bold text-slate-700">
                  Nightly Rate (CAD) *
                </label>
                <input
                  type="number"
                  required
                  min="1"
                  step="0.01"
                  value={editPrice}
                  onChange={(e) => setEditPrice(e.target.value)}
                  className="w-full px-4 py-2.5 rounded-xl border border-slate-200 bg-slate-50 text-sm font-bold outline-none focus:ring-2 focus:ring-amber-500"
                />
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-bold text-slate-700">
                  Category
                </label>
                <select
                  value={editCategory}
                  onChange={(e) => setEditCategory(e.target.value)}
                  className="w-full px-4 py-2.5 rounded-xl border border-slate-200 bg-slate-50 text-sm font-semibold outline-none focus:ring-2 focus:ring-amber-500"
                >
                  <option value="Standard">Standard</option>
                  <option value="Suite">Suite</option>
                  <option value="Luxury">Luxury</option>
                  {!['Standard', 'Suite', 'Luxury'].includes(editCategory) && (
                    <option value={editCategory}>{editCategory}</option>
                  )}
                </select>
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-bold text-slate-700">
                  Guest Capacity
                </label>
                <input
                  type="number"
                  min={1}
                  max={20}
                  required
                  value={editCapacity}
                  onChange={(e) =>
                    setEditCapacity(Math.max(1, parseInt(e.target.value, 10) || 1))
                  }
                  className="w-full px-4 py-2.5 rounded-xl border border-slate-200 bg-slate-50 text-sm font-bold outline-none focus:ring-2 focus:ring-amber-500"
                />
              </div>

              <div className="sm:col-span-2 space-y-1.5">
                <label className="text-xs font-bold text-slate-700">
                  Description *
                </label>
                <textarea
                  rows={3}
                  required
                  value={editDescription}
                  onChange={(e) => setEditDescription(e.target.value)}
                  className="w-full px-4 py-2.5 rounded-xl border border-slate-200 bg-slate-50 text-sm outline-none focus:ring-2 focus:ring-amber-500"
                />
              </div>

              <div className="sm:col-span-2 flex items-center justify-between p-3.5 rounded-2xl bg-amber-50/60 border border-amber-100">
                <label
                  htmlFor="edit-featured"
                  className="flex items-center gap-2 text-xs font-bold text-amber-900 cursor-pointer"
                >
                  <Star className="h-4 w-4 fill-amber-400 text-amber-500" />
                  Feature this suite on the homepage
                </label>
                <input
                  id="edit-featured"
                  type="checkbox"
                  checked={editFeatured}
                  onChange={(e) => setEditFeatured(e.target.checked)}
                  className="h-5 w-5 accent-amber-600 cursor-pointer"
                />
              </div>

              <div className="sm:col-span-2 space-y-2">
                <label className="text-xs font-bold text-slate-700">
                  Suite Photo (optional — leave unchanged to keep current photo)
                </label>
                <div className="flex flex-col sm:flex-row items-center gap-4 p-3.5 rounded-2xl border border-slate-200 bg-slate-50">
                  {editImagePreview && (
                    <div className="relative h-20 w-28 rounded-xl overflow-hidden border border-slate-200 shrink-0 bg-white">
                      <Image
                        src={editImagePreview}
                        alt={editName || 'Suite preview'}
                        fill
                        unoptimized={editImagePreview.startsWith('blob:')}
                        sizes="112px"
                        className="object-cover"
                      />
                    </div>
                  )}
                  <label className="flex-1 w-full flex items-center justify-center gap-2 px-4 py-3 rounded-xl border border-dashed border-slate-300 bg-white hover:border-slate-900 cursor-pointer text-xs font-bold text-slate-700 transition-colors">
                    <UploadCloud className="h-4 w-4 text-amber-600" />
                    {editImageFile
                      ? editImageFile.name
                      : 'Upload Replacement Image (JPG, PNG, WebP, AVIF)'}
                    <input
                      type="file"
                      accept="image/jpeg,image/png,image/webp,image/avif"
                      onChange={handleEditImageChange}
                      className="hidden"
                    />
                  </label>
                </div>
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <Button
                type="button"
                variant="outline"
                onClick={() => setEditingRoom(null)}
                className="rounded-xl"
              >
                Cancel
              </Button>
              <Button
                type="submit"
                disabled={savingRoom}
                className="rounded-xl bg-slate-900 hover:bg-amber-600 text-white font-bold"
              >
                {savingRoom ? (
                  <Loader2 className="h-4 w-4 animate-spin mr-2" />
                ) : (
                  <Save className="h-4 w-4 mr-2" />
                )}
                Save Changes
              </Button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}