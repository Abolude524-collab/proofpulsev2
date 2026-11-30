import * as ImagePicker from "expo-image-picker";
import { useCallback, useState } from "react";

import {
  ACCEPTED_IMAGE_TYPES,
  MAX_IMAGE_BYTES,
  MAX_IMAGE_MB,
  type AcceptedImageMime,
} from "../shared/constants";
import { formatFileSize } from "../shared/format";

/**
 * Client-side problem with the chosen image. Deliberately shaped like the
 * analysis error payload so the same alert component can render it.
 */
export type ImagePickerError = {
  code: string;
  message: string;
  retryable: boolean;
};

export type UseImagePickerResult = {
  imageUri: string | null;
  pickFromCamera: () => Promise<string | null>;
  pickFromGallery: () => Promise<string | null>;
  removeImage: () => void;
  error: ImagePickerError | null;
  /** True while a permission prompt or the OS picker is on screen. */
  isPicking: boolean;
};

type PickSource = "camera" | "library";

const PICKER_OPTIONS: ImagePicker.ImagePickerOptions = {
  mediaTypes: ["images"],
  allowsEditing: false,
  allowsMultipleSelection: false,
  // Slightly compressed so a modern phone photo stays under the upload ceiling.
  quality: 0.9,
  exif: false,
};

const TYPE_ERROR: ImagePickerError = {
  code: "unsupported_image_type",
  message: "This file type isn't supported. Choose a JPEG, PNG, or WebP image.",
  retryable: false,
};

function mimeFromFileName(uri: string, fileName?: string | null): AcceptedImageMime | null {
  const candidate = (fileName ?? uri).split(/[?#]/)[0]?.toLowerCase() ?? "";
  const dot = candidate.lastIndexOf(".");
  if (dot === -1) return null;

  const extension = candidate.slice(dot + 1);
  if (extension === "jpg" || extension === "jpeg") return "image/jpeg";
  if (extension === "png") return "image/png";
  if (extension === "webp") return "image/webp";
  return null;
}

/**
 * Pickers occasionally report `application/octet-stream` or nothing at all, so
 * the declared type wins when it is one we accept and the file name is the
 * fallback. Anything else is rejected rather than guessed at; the server sniffs
 * the magic bytes again before the image is read.
 */
function acceptedMimeType(asset: ImagePicker.ImagePickerAsset): AcceptedImageMime | null {
  const declared = asset.mimeType?.trim().toLowerCase();
  if (declared && (ACCEPTED_IMAGE_TYPES as readonly string[]).includes(declared)) {
    return declared as AcceptedImageMime;
  }
  if (declared) return null;
  return mimeFromFileName(asset.uri, asset.fileName);
}

function checkAsset(asset: ImagePicker.ImagePickerAsset): ImagePickerError | null {
  if (!acceptedMimeType(asset)) return TYPE_ERROR;

  if (typeof asset.fileSize === "number" && asset.fileSize > MAX_IMAGE_BYTES) {
    return {
      code: "image_too_large",
      message: `This image is ${formatFileSize(asset.fileSize)}. Choose one under ${MAX_IMAGE_MB} MB.`,
      retryable: false,
    };
  }

  return null;
}

async function requestPermission(source: PickSource): Promise<ImagePickerError | null> {
  const permission =
    source === "camera"
      ? await ImagePicker.requestCameraPermissionsAsync()
      : await ImagePicker.requestMediaLibraryPermissionsAsync();

  if (permission.granted) return null;

  if (source === "camera") {
    return {
      code: "camera_permission_denied",
      message: permission.canAskAgain
        ? "ProofPulse needs camera access to photograph a claim. Allow camera access and try again."
        : "Camera access is off for ProofPulse. Turn it on in Settings, or choose a photo from your library.",
      retryable: permission.canAskAgain,
    };
  }

  return {
    code: "library_permission_denied",
    message: permission.canAskAgain
      ? "ProofPulse needs access to your photos to read a screenshot. Allow photo access and try again."
      : "Photo access is off for ProofPulse. Turn it on in Settings, or take a photo instead.",
    retryable: permission.canAskAgain,
  };
}

/**
 * Wraps expo-image-picker with the permission prompts and the client-side
 * limits from `shared/constants`. Returns the accepted URI from each pick so a
 * caller can lift the selection into its own state if it needs to.
 */
export function useImagePicker(): UseImagePickerResult {
  const [imageUri, setImageUri] = useState<string | null>(null);
  const [error, setError] = useState<ImagePickerError | null>(null);
  const [isPicking, setIsPicking] = useState(false);

  const pick = useCallback(async (source: PickSource): Promise<string | null> => {
    setIsPicking(true);
    setError(null);

    try {
      const denied = await requestPermission(source);
      if (denied) {
        setError(denied);
        return null;
      }

      const result =
        source === "camera"
          ? await ImagePicker.launchCameraAsync(PICKER_OPTIONS)
          : await ImagePicker.launchImageLibraryAsync(PICKER_OPTIONS);

      if (result.canceled || result.assets.length === 0) return null;

      const asset = result.assets[0];
      if (!asset) return null;

      const problem = checkAsset(asset);
      if (problem) {
        setError(problem);
        return null;
      }

      setImageUri(asset.uri);
      return asset.uri;
    } catch {
      setError({
        code: "picker_failed",
        message:
          source === "camera"
            ? "We couldn't open the camera. Try again, or choose a photo from your library."
            : "We couldn't open your photo library. Try again, or take a photo instead.",
        retryable: true,
      });
      return null;
    } finally {
      setIsPicking(false);
    }
  }, []);

  const pickFromCamera = useCallback(() => pick("camera"), [pick]);
  const pickFromGallery = useCallback(() => pick("library"), [pick]);

  const removeImage = useCallback(() => {
    setImageUri(null);
    setError(null);
  }, []);

  return { imageUri, pickFromCamera, pickFromGallery, removeImage, error, isPicking };
}
