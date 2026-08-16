import { getObservationStore, listObservations } from "@/lib/server/cheat-file-adapter";
import { ObservationsClient } from "@/components/observations/observations-client";

export default async function ObservationsPage() {
  const [observations, store] = await Promise.all([
    listObservations(),
    getObservationStore()
  ]);
  return <ObservationsClient initialObservations={observations} initialStore={store} />;
}
