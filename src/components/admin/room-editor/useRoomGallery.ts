import { useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import {
  deleteAdminRoomImage,
  reorderAdminRoomImages,
  setAdminRoomCoverImage,
  updateAdminRoomImage,
  uploadAdminRoomImages,
} from "@/lib/services/adminRoomAction";
import { sortRoomImages } from "@/lib/services/roomUtils";
import type {
  RoomImageCategory,
  RoomImageRecord,
  SuiteRecord,
} from "@/lib/types/rooms";

export function useRoomGallery(initialSuite: SuiteRecord) {
  const router = useRouter();
  // Photo gallery state
  const [images, setImages] = useState<RoomImageRecord[]>(
    sortRoomImages(
      initialSuite.images.filter((i) => !i.id.startsWith("legacy-cover-"))
    )
  );
  const [uploadCategory, setUploadCategory] =
    useState<RoomImageCategory>("bedroom");
  const [uploading, setUploading] = useState(false);
  const [busyImageId, setBusyImageId] = useState<string | null>(null);

  const handleUploadFiles = async (fileList: FileList | null) => {
    if (!fileList || fileList.length === 0) return;
    try {
      setUploading(true);
      const payload = new FormData();
      payload.set("roomId", initialSuite.id);
      payload.set("category", uploadCategory);
      for (const file of Array.from(fileList)) {
        payload.append("images", file);
      }

      const res = await uploadAdminRoomImages(payload);
      if (!res.success || !res.images) {
        toast.error(res.error || "Photo upload failed.");
        return;
      }

      setImages((prev) =>
        sortRoomImages([...prev, ...(res.images as RoomImageRecord[])])
      );
      toast.success(
        `Uploaded ${res.images.length} photo${res.images.length === 1 ? "" : "s"}.`
      );
      router.refresh();
    } finally {
      setUploading(false);
    }
  };

  const handleSaveImageMeta = async (img: RoomImageRecord) => {
    try {
      setBusyImageId(img.id);
      const res = await updateAdminRoomImage({
        roomId: initialSuite.id,
        imageId: img.id,
        caption: img.caption,
        alt_text: img.alt_text,
        category: img.category,
      });
      if (!res.success) {
        toast.error(res.error || "Could not update photo details.");
        return;
      }
      toast.success("Photo details saved.");
      router.refresh();
    } finally {
      setBusyImageId(null);
    }
  };

  const handleSetCover = async (img: RoomImageRecord) => {
    try {
      setBusyImageId(img.id);
      const res = await setAdminRoomCoverImage({
        roomId: initialSuite.id,
        imageId: img.id,
      });
      if (!res.success) {
        toast.error(res.error || "Could not set cover photo.");
        return;
      }
      setImages((prev) =>
        sortRoomImages(
          prev.map((item) => ({
            ...item,
            is_cover: item.id === img.id,
          }))
        )
      );
      toast.success("Cover photo updated.");
      router.refresh();
    } finally {
      setBusyImageId(null);
    }
  };

  const handleMoveImage = async (index: number, delta: -1 | 1) => {
    const targetIdx = index + delta;
    if (targetIdx < 0 || targetIdx >= images.length) return;

    const next = [...images];
    const [moved] = next.splice(index, 1);
    next.splice(targetIdx, 0, moved);
    const reindexed = next.map((item, idx) => ({ ...item, sort_order: idx }));
    setImages(reindexed);

    const res = await reorderAdminRoomImages({
      roomId: initialSuite.id,
      orderedImageIds: reindexed.map((i) => i.id),
    });
    if (!res.success) {
      toast.error(res.error || "Could not save gallery order.");
      return;
    }
    toast.success("Gallery order updated.");
    router.refresh();
  };

  const handleDeleteImage = async (img: RoomImageRecord) => {
    if (!confirm("Permanently remove this photo from the suite gallery?")) {
      return;
    }
    try {
      setBusyImageId(img.id);
      const res = await deleteAdminRoomImage({
        roomId: initialSuite.id,
        imageId: img.id,
      });
      if (!res.success) {
        toast.error(res.error || "Could not delete photo.");
        return;
      }
      setImages((prev) => {
        const remaining = prev.filter((item) => item.id !== img.id);
        if (res.promotedCoverId) {
          return sortRoomImages(
            remaining.map((item) => ({
              ...item,
              is_cover: item.id === res.promotedCoverId,
            }))
          );
        }
        return remaining;
      });
      toast.success("Photo removed.");
      router.refresh();
    } finally {
      setBusyImageId(null);
    }
  };

  return {
    images,
    setImages,
    uploadCategory,
    setUploadCategory,
    uploading,
    busyImageId,
    handleUploadFiles,
    handleSaveImageMeta,
    handleSetCover,
    handleMoveImage,
    handleDeleteImage,
  };
}
