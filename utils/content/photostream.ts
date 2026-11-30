import "server-only";
import { cache } from "react";
import { unstable_cache } from "next/cache";
import { GetObjectCommand } from "@aws-sdk/client-s3";
import { getR2Client } from "@/utils/r2";
import {
  buildLivePhotoCollections,
  listPhotoObjects,
  readPhotoMetadata,
  type PhotoObject,
} from "@/utils/r2Photos";
import { photoCollections } from "@/config/photoCollections";
import { applyCollectionPlaces } from "@/utils/photoPlaces";
import { journalSlugFor } from "@/utils/photoJournal";
import { getPostSlugs } from "@/utils/content/posts";
import type { PhotoCollection, StreamPhoto } from "@/types/photostream";
import { R2_REQUEST_TIMEOUT_MS } from "@/config/constants";

function withJournalLinks(collections: PhotoCollection[]): PhotoCollection[] {
  let slugs: Set<string>;
  try {
    slugs = new Set(getPostSlugs());
  } catch (error) {
    // A filesystem problem only means "no link", never a broken photos page.
    console.error("journal slug lookup failed", error);
    return collections;
  }
  const link = (photo: StreamPhoto): StreamPhoto => {
    const journal = photo.journal ?? journalSlugFor(photo.date, slugs);
    return journal === photo.journal ? photo : { ...photo, journal };
  };
  return collections.map((collection) => ({
    ...collection,
    photos: collection.photos.map(link),
    sets: collection.sets?.map((set) => ({
      ...set,
      photos: set.photos.map(link),
    })),
  }));
}

const listCached = unstable_cache(
  async (bucket: string, _endpoint: string) =>
    listPhotoObjects(getR2Client(), bucket),
  ["live-photo-objects-v1"],
  { revalidate: 30 }
);
const readCached = unstable_cache(
  async (
    bucket: string,
    publicUrl: string,
    _endpoint: string,
    object: PhotoObject
  ) => {
    const response = await getR2Client().send(
      new GetObjectCommand({
        Bucket: bucket,
        Key: object.key,
        IfMatch: object.version.startsWith('"') ? object.version : undefined,
      }),
      { abortSignal: AbortSignal.timeout(R2_REQUEST_TIMEOUT_MS) }
    );
    if (!response.Body) throw new Error(`No image body: ${object.key}`);
    return readPhotoMetadata(
      Buffer.from(await response.Body.transformToByteArray()),
      object,
      publicUrl
    );
  },
  ["live-photo-metadata-v1"],
  { revalidate: false }
);

const getPhotoCollections = cache(async (): Promise<PhotoCollection[]> => {
  // Uploads are discovered from the bucket listing (cached 30s in
  // listCached) and the photos routes revalidate on a short interval, so a
  // new upload appears within a minute — no per-request render needed.
  const bucket = process.env.PHOTOS_R2_BUCKET || "photos";
  const publicUrl =
    process.env.PHOTOS_PUBLIC_URL ||
    "https://pub-e85be102871845218dcda1cc49c78508.r2.dev";
  const endpoint = process.env.R2_ENDPOINT || "";
  try {
    const objects = await listCached(bucket, endpoint);
    return withJournalLinks(
      applyCollectionPlaces(
        await buildLivePhotoCollections(
          objects,
          (object) => readCached(bucket, publicUrl, endpoint, object),
          photoCollections
        )
      )
    );
  } catch (error) {
    // A bucket outage (or a build without R2 credentials) must not take the
    // photos pages down with it; the next revalidation retries.
    console.error("live photo collections failed", error);
    return [];
  }
});

export const getPhotostream = cache(async (): Promise<StreamPhoto[]> => {
  const unique = new Map<string, StreamPhoto>();
  for (const collection of await getPhotoCollections()) {
    for (const photo of collection.photos) {
      if (!unique.has(photo.id)) unique.set(photo.id, photo);
    }
  }
  return [...unique.values()].sort((a, b) =>
    (b.date ?? b.addedAt ?? "").localeCompare(a.date ?? a.addedAt ?? "")
  );
});

export const getPhotosets = cache(async () =>
  (await getPhotoCollections()).flatMap((collection) => [
    { ...collection, parentSlug: undefined as string | undefined },
    ...(collection.sets ?? []).map((set) => ({
      ...set,
      photos: set.photos.map(
        (photo) =>
          collection.photos.find((item) => item.id === photo.id) ?? photo
      ),
      cover: set.photos[0]?.id,
      place: collection.place,
      description: undefined,
      parentSlug: collection.slug,
      sets: undefined,
    })),
  ])
);
