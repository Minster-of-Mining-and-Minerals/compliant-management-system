import { useMemo } from "react";
import { useGetSectorNodesWithFlatChildrenQuery } from "@/redux/api/sectorNodeApi";

/**
 * Sectors and their departments as one list: "Sector" and "Sector › Department".
 *
 * The /sector-nodes/flat endpoint returns [{ sector, children }], although the
 * query is typed as SectorNode[]; the shape is converted here in one place.
 */
type FlatSector = {
  sector: { sector_node_id: string; name: string; name_am?: string | null };
  children?: { sector_node_id: string; name: string; name_am?: string | null }[];
};

export function useDepartmentOptions() {
  const { data = [], isLoading } = useGetSectorNodesWithFlatChildrenQuery();
  const options = useMemo(
    () =>
      (data as unknown as FlatSector[]).flatMap(({ sector, children = [] }) => [
        { id: sector.sector_node_id, label: sector.name },
        ...children.map((c) => ({ id: c.sector_node_id, label: `${sector.name} › ${c.name}` })),
      ]),
    [data],
  );
  return { options, isLoading };
}
