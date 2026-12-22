"use client";

import Image from "next/image";
import { useState, type ReactNode } from "react";
import type { StoryImage } from "@/lib/weekly-stories";
import styles from "./weekly.module.css";

export function StoryPhoto({ image, priority, fallback }: { image: StoryImage; priority?: boolean; fallback?: ReactNode }) {
  const [failed, setFailed] = useState(false);
  if (failed) return fallback;
  return <figure className={styles.storyPhoto}>
    <Image src={image.url} alt={image.alt} width={image.width} height={image.height}
      title={image.provider === "generated" ? undefined : `${image.author} · ${image.license}`}
      sizes={priority ? "(max-width: 900px) calc(100vw - 40px), 680px" : "(max-width: 700px) calc(100vw - 40px), 390px"}
      loading={priority ? "eager" : "lazy"}
      onError={() => setFailed(true)} />
    <figcaption className="sr-only">
      {image.caption && <span>{image.caption} </span>}
      {image.provider === "generated" ? <span>Ilustracja AI · {image.author}</span> : <>
        <span>Fot.: {image.author} · </span>
        {image.license_url ? <a href={image.license_url} target="_blank" rel="noopener noreferrer" className="underline">{image.license}</a> : image.license}
        {image.source_url && <> · <a href={image.source_url} target="_blank" rel="noopener noreferrer" className="underline">Źródło zdjęcia</a></>}
      </>}
    </figcaption>
  </figure>;
}
