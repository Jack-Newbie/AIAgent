import { clsx, type ClassValue } from "clsx"
import { twMerge } from "tailwind-merge"

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs))
}

// 使用内存存储代替 sessionStorage，避免配额限制
const imageStore = new Map<string, { imageUrl: string; prompt?: string }>();

export function storePendingImage(imageUrl: string, prompt?: string): string {
  const key = `pending_publish_image_${Date.now()}`;
  try {
    imageStore.set(key, { imageUrl, prompt });
    console.log('[storePendingImage] Image stored in memory, key:', key);
  } catch (error) {
    console.error('[storePendingImage] Failed to store image:', error);
  }
  return key;
}

export function getPendingImage(key: string): { imageUrl: string | null; prompt: string | null } {
  try {
    const data = imageStore.get(key);
    if (data) {
      console.log('[getPendingImage] Image retrieved from memory, key:', key);
      return { imageUrl: data.imageUrl, prompt: data.prompt || null };
    }
    return { imageUrl: null, prompt: null };
  } catch (error) {
    console.error('[getPendingImage] Failed to get image:', error);
    return { imageUrl: null, prompt: null };
  }
}

export function clearPendingImage(key: string): void {
  try {
    imageStore.delete(key);
    console.log('[clearPendingImage] Image cleared from memory, key:', key);
  } catch (error) {
    console.error('[clearPendingImage] Failed to clear image:', error);
  }
}
