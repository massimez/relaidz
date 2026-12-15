import { findCommune } from "../src/geo/index.ts";
import { getStatusLabel, RelaiDz } from "../src/index.ts";

const relai = new RelaiDz({
  carriers: {
    sandbox: {},
  },
});

const health = await relai.healthCheck();
console.log("Health:", health);

const commune = findCommune(16, "el-harrach");
console.log("Matched commune:", commune);

const { quotes } = await relai.getRates({ fromWilaya: 16, toWilaya: 31 });
console.log("Rates (Alger -> Oran):", quotes);

const parcel = await relai.carrier("sandbox").createParcel({
  orderId: "CMD-1042",
  recipient: {
    firstName: "Karim",
    lastName: "Benali",
    phone: "+213 550 12 34 56",
  },
  destination: {
    wilayaCode: 31,
    commune: "Oran",
    address: "Rue Larbi Ben Mhidi",
  },
  deliveryType: "home",
  codAmount: 3500,
  products: [{ name: "T-shirt", quantity: 2 }],
});

console.log("Created parcel:", parcel.tracking);
console.log(
  "Status labels:",
  getStatusLabel(parcel.status, "en"),
  "/",
  getStatusLabel(parcel.status, "fr"),
  "/",
  getStatusLabel(parcel.status, "ar")
);

const batchTrack = await relai.trackParcels("sandbox", [parcel.tracking]);
console.log("Tracked:", batchTrack.results[0]?.status);
