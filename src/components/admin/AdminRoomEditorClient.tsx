"use client";

import { useState } from "react";
import type { SuiteRecord } from "@/lib/types/rooms";
import type { EditorTab, OtherSuiteSummary } from "./room-editor/roomEditorTypes";
import { useRoomConnections } from "./room-editor/useRoomConnections";
import { useRoomGallery } from "./room-editor/useRoomGallery";
import { useSuiteDetails } from "./room-editor/useSuiteDetails";
import AmenitiesTab from "./room-editor/AmenitiesTab";
import DetailsTab from "./room-editor/DetailsTab";
import GalleryTab from "./room-editor/GalleryTab";
import PoliciesTab from "./room-editor/PoliciesTab";
import RoomEditorHeader from "./room-editor/RoomEditorHeader";
import RoomEditorTabs from "./room-editor/RoomEditorTabs";

export default function AdminRoomEditorClient({
  initialSuite,
  otherSuites,
}: {
  initialSuite: SuiteRecord;
  otherSuites: OtherSuiteSummary[];
}) {
  const [activeTab, setActiveTab] = useState<EditorTab>("details");
  const details = useSuiteDetails(initialSuite);
  const gallery = useRoomGallery(initialSuite);
  const connections = useRoomConnections(initialSuite);

  return (
    <div className="max-w-6xl mx-auto space-y-6 pb-24">
      <RoomEditorHeader
        details={details}
        gallery={gallery}
        initialSuite={initialSuite}
      />

      <RoomEditorTabs
        activeTab={activeTab}
        setActiveTab={setActiveTab}
        details={details}
        gallery={gallery}
      />

      {/* TAB 1: DETAILS & SPECS */}
      {activeTab === "details" && (
        <DetailsTab details={details} />
      )}

      {/* TAB 2: MULTI-PHOTO GALLERY MANAGER */}
      {activeTab === "gallery" && (
        <GalleryTab gallery={gallery} name={details.name} />
      )}

      {/* TAB 3: AMENITIES & HIGHLIGHTS */}
      {activeTab === "amenities" && (
        <AmenitiesTab details={details} />
      )}

      {/* TAB 4: STAY RULES & ADJOINING SUITES */}
      {activeTab === "policies" && (
        <PoliciesTab
          details={details}
          connections={connections}
          otherSuites={otherSuites}
        />
      )}
    </div>
  );
}
