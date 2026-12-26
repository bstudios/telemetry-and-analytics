import { env } from "cloudflare:workers";
import { redirect, type ActionFunctionArgs } from "react-router";
import { db } from "../d1client.server";
import { AdamRMSInstallations } from "../db/schema/AdamRMSInstallations";
import { z as zod } from "zod";
import { and, eq, isNotNull, isNull } from "drizzle-orm";
import { AdamRMSTimeSeries } from "~/db/schema/AdamRMSTimeSeries";

export const loader = async () => redirect("/privacy-and-security");

export const apiData = [
  {
    key: "nanoid",
    description:
      "Unique identifier for the installation. This is a 21 character long random string, first generated when a new AdamRMS installation is installed.",
    modes: ["Limited", "Standard"],
  },
  {
    key: "rootUrl",
    description:
      "The root URL of the AdamRMS installation as configured on the server (this is not validated against the referrer). This is used to identify the installation, and is displayed in the table of installations if this option is selected in the server config.",
    modes: ["Limited", "Standard"],
  },
  {
    key: "version",
    description:
      "The version of the AdamRMS installation installed on the server. This is not validated.",
    modes: ["Limited", "Standard"],
  },
  {
    key: "devMode",
    description:
      "Whether the installation is in development mode, as configured on the server using an environment variable. Installations in development mode are not counted in statistics.",
    modes: ["Limited", "Standard"],
  },
  {
    key: "userDefinedString",
    description:
      "A user-defined string that can be used to identify the installation in the table of installations, if configured on the server. This is optional, and defaults to a blank string.",
    modes: ["Limited", "Standard"],
  },
  {
    key: "instances",
    description: "The number of businesses setup on the AdamRMS installation.",
    modes: ["Limited", "Standard"],
  },
  {
    key: "users",
    description: "The number of users in the AdamRMS installation.",
    modes: ["Standard"],
  },
  {
    key: "assetsCount",
    description: "The number of assets in the AdamRMS installation.",
    modes: ["Standard"],
  },
  {
    key: "assetsValueUSD",
    description:
      "The total value of the assets in the AdamRMS installation in USD.",
    modes: ["Standard"],
  },
  {
    key: "assetsMassKg",
    description:
      "The total mass of the assets in the AdamRMS installation in kilograms.",
    modes: ["Standard"],
  },
];

const validator = zod.object({
  nanoid: zod.string().min(21).max(21).optional(),
  rootUrl: zod.string().min(1),
  version: zod.string().max(50).min(3),
  hidden: zod.boolean().optional(),
  devMode: zod.boolean(),
  userDefinedString: zod.string().optional(),
  metaData: zod.object({
    instances: zod.number().or(zod.boolean()).optional(),
    users: zod.number().or(zod.boolean()).optional(),
    assetsCount: zod.number().or(zod.boolean()).optional(),
    assetsValueUSD: zod.number().or(zod.boolean()).optional(),
    assetsMassKg: zod.number().or(zod.boolean()).optional(),
  }),
});

type MetaData = NonNullable<typeof AdamRMSTimeSeries.$inferInsert.metaData>;

const json = (body: unknown, status: number) =>
  Response.json(body, { status });

/**
 * Responds with the first validation message for each field, keyed by the
 * path of the field (ie `metaData.users`)
 */
const validationError = (error: zod.ZodError) => {
  const fieldErrors: { [path: string]: string } = {};
  for (const issue of error.issues) {
    const path = issue.path
      .map((segment, i) =>
        typeof segment === "number"
          ? `[${segment}]`
          : (i === 0 ? "" : ".") + String(segment)
      )
      .join("");
    if (fieldErrors[path] === undefined) fieldErrors[path] = issue.message;
  }
  return json({ fieldErrors }, 422);
};

export const action = async ({ request }: ActionFunctionArgs) => {
  if (request.method !== "PUT") {
    return json({ message: "Method not allowed" }, 405);
  }
  // Populated by Cloudflare for requests that arrive through its network
  const cf = (request.cf ?? {}) as Partial<IncomingRequestCfProperties>;
  let payload: unknown;
  try {
    payload = await request.json();
  } catch {
    return json({ message: "Invalid JSON" }, 400);
  }
  const validated = validator.safeParse(payload);
  if (!validated.success) return validationError(validated.error);

  const findInstallation = await db(env.DB)
    .select({ id: AdamRMSInstallations.id })
    .from(AdamRMSInstallations)
    .where(
      and(
        validated.data.nanoid
          ? eq(AdamRMSInstallations.uuid, validated.data.nanoid)
          : and(
              eq(AdamRMSInstallations.rootUrl, validated.data.rootUrl),
              isNull(AdamRMSInstallations.uuid)
            ),
        isNotNull(AdamRMSInstallations.rootUrl)
      )
    )
    .limit(1);
  let installationId: number;
  const installationData = {
    uuid: validated.data.nanoid || null,
    rootUrl: validated.data.rootUrl,
    latestHeardTimestamp: new Date(),
    version: validated.data.version,
    devMode: validated.data.devMode,
    hidden: validated.data.hidden || false,
    asn: cf.asOrganization + " (" + cf.asn + ")",
    location:
      cf.city +
      ", " +
      cf.region +
      ", " +
      cf.country +
      ", " +
      cf.continent +
      " (via " +
      cf.colo +
      ")",
    userDefinedString: validated.data.userDefinedString || "",
    metaData: {
      instances:
        validated.data.metaData.instances !== true
          ? Number(validated.data.metaData.instances)
          : false,
      users: Number.isInteger(validated.data.metaData.users)
        ? Number(validated.data.metaData.users)
        : false,
      assetsCount: Number.isInteger(validated.data.metaData.assetsCount)
        ? Number(validated.data.metaData.assetsCount)
        : false,
      assetsValueUSD: Number.isInteger(validated.data.metaData.assetsValueUSD)
        ? validated.data.metaData.assetsValueUSD
        : false,
      assetsMassKg: Number.isInteger(validated.data.metaData.assetsMassKg)
        ? validated.data.metaData.assetsMassKg
        : false,
    } as MetaData,
  };
  if (findInstallation.length > 0) {
    installationId = findInstallation[0].id;
    const update = await db(env.DB)
      .update(AdamRMSInstallations)
      .set({ ...installationData })
      .where(eq(AdamRMSInstallations.id, installationId));
    if (update.error) return json({ message: update.error }, 500);
  } else {
    const insert = await db(env.DB)
      .insert(AdamRMSInstallations)
      .values({
        firstHeardTimestamp: new Date(),
        ...installationData,
      })
      .returning({ insertedId: AdamRMSInstallations.id });
    installationId = insert[0].insertedId;
  }

  const insertTimeSeries = await db(env.DB)
    .insert(AdamRMSTimeSeries)
    .values({
      installationId: installationId,
      timestamp: new Date(),
      version: validated.data.version,
      metaData: {
        instances: validated.data.metaData.instances || false,
        users: validated.data.metaData.users || false,
        assetsCount: validated.data.metaData.assetsCount || false,
        assetsValueUSD: validated.data.metaData.assetsValueUSD || false,
        assetsMassKg: validated.data.metaData.assetsMassKg || false,
      } as MetaData,
    });
  if (insertTimeSeries.error)
    return json({ message: insertTimeSeries.error }, 500);
  return json({}, 200);
};
