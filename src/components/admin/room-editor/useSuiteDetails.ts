import { useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { updateAdminRoomDetails } from "@/lib/services/adminRoomAction";
import { slugifyRoomName } from "@/lib/services/roomUtils";
import type {
  BedConfigItem,
  RoomStatus,
  SuiteRecord,
} from "@/lib/types/rooms";

export function useSuiteDetails(initialSuite: SuiteRecord) {
  const router = useRouter();
  const [savingDetails, setSavingDetails] = useState(false);
  // Suite detail fields
  const [name, setName] = useState(initialSuite.name);
  const [slug, setSlug] = useState(initialSuite.slug);
  const [roomNumber, setRoomNumber] = useState(initialSuite.room_number);
  const [status, setStatus] = useState<RoomStatus>(initialSuite.status);
  const [category, setCategory] = useState(initialSuite.category);
  const [pricePerNight, setPricePerNight] = useState(
    String(initialSuite.price_per_night)
  );
  const [shortDescription, setShortDescription] = useState(
    initialSuite.short_description
  );
  const [description, setDescription] = useState(initialSuite.description);
  const [sizeSqft, setSizeSqft] = useState(initialSuite.size_sqft);
  const [bathrooms, setBathrooms] = useState(initialSuite.bathrooms);
  const [floorLabel, setFloorLabel] = useState(initialSuite.floor_label);
  const [viewType, setViewType] = useState(initialSuite.view_type);
  const [maxAdults, setMaxAdults] = useState(initialSuite.max_adults);
  const [maxChildren, setMaxChildren] = useState(initialSuite.max_children);
  const [bedConfig, setBedConfig] = useState<BedConfigItem[]>(
    initialSuite.bed_configuration
  );
  const [amenities, setAmenities] = useState<string[]>(initialSuite.amenities);
  const [highlights, setHighlights] = useState<string[]>(
    initialSuite.highlights
  );
  const [newHighlight, setNewHighlight] = useState("");
  const [petFriendly, setPetFriendly] = useState(initialSuite.pet_friendly);
  const [accessible, setAccessible] = useState(initialSuite.accessible);
  const [smokingAllowed, setSmokingAllowed] = useState(
    initialSuite.smoking_allowed
  );
  const [minNights, setMinNights] = useState(initialSuite.min_nights);
  const [maxNights, setMaxNights] = useState(initialSuite.max_nights);
  const [isFeatured, setIsFeatured] = useState(initialSuite.is_featured);
  const [sortOrder, setSortOrder] = useState(initialSuite.sort_order);

  const handleSaveAllDetails = async () => {
    try {
      setSavingDetails(true);
      const res = await updateAdminRoomDetails({
        id: initialSuite.id,
        name,
        slug: slug.trim() || slugifyRoomName(name),
        room_number: roomNumber,
        short_description: shortDescription,
        description,
        category,
        status,
        price_per_night: Number(pricePerNight),
        max_adults: maxAdults,
        max_children: maxChildren,
        size_sqft: sizeSqft,
        bathrooms,
        floor_label: floorLabel,
        view_type: viewType,
        bed_configuration: bedConfig,
        amenities,
        highlights,
        pet_friendly: petFriendly,
        accessible,
        smoking_allowed: smokingAllowed,
        min_nights: minNights,
        max_nights: maxNights,
        is_featured: isFeatured,
        sort_order: sortOrder,
      });

      if (!res.success) {
        toast.error(res.error || "Could not save suite details.");
        return;
      }

      if (res.slug) setSlug(res.slug);
      toast.success("Suite details saved.");
      router.refresh();
    } finally {
      setSavingDetails(false);
    }
  };

  const handleAddHighlight = () => {
    const trimmed = newHighlight.trim();
    if (!trimmed) return;
    setHighlights((prev) => [...prev, trimmed]);
    setNewHighlight("");
  };

  const toggleAmenity = (key: string) => {
    setAmenities((prev) =>
      prev.includes(key) ? prev.filter((k) => k !== key) : [...prev, key]
    );
  };

  return {
    savingDetails,
    name,
    setName,
    slug,
    setSlug,
    roomNumber,
    setRoomNumber,
    status,
    setStatus,
    category,
    setCategory,
    pricePerNight,
    setPricePerNight,
    shortDescription,
    setShortDescription,
    description,
    setDescription,
    sizeSqft,
    setSizeSqft,
    bathrooms,
    setBathrooms,
    floorLabel,
    setFloorLabel,
    viewType,
    setViewType,
    maxAdults,
    setMaxAdults,
    maxChildren,
    setMaxChildren,
    bedConfig,
    setBedConfig,
    amenities,
    setAmenities,
    highlights,
    setHighlights,
    newHighlight,
    setNewHighlight,
    petFriendly,
    setPetFriendly,
    accessible,
    setAccessible,
    smokingAllowed,
    setSmokingAllowed,
    minNights,
    setMinNights,
    maxNights,
    setMaxNights,
    isFeatured,
    setIsFeatured,
    sortOrder,
    setSortOrder,
    handleSaveAllDetails,
    handleAddHighlight,
    toggleAmenity,
  };
}
