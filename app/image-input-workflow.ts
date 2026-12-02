type LoadImageResult = Pick<
  HTMLImageElement,
  "naturalWidth" | "naturalHeight" | "width" | "height"
>;

type PrepareImageUploadOptions<TImage extends LoadImageResult> = {
  createObjectUrl: (file: Blob) => string;
  file: File;
  getLoadedImageStatus: (fileName: string, extremeRatio: boolean) => string;
  loadImageFromUrl: (url: string) => Promise<TImage>;
  maxAspectRatio: number;
  convertHeic: (file: File) => Promise<Blob>;
  revokeObjectUrl: (url: string) => void;
};

export type PreparedImageUpload<TImage extends LoadImageResult> = {
  image: TImage;
  status: string;
  url: string;
};

export const isExtremeAspectRatio = (width: number, height: number, maxAspectRatio: number) => {
  const ratio = width / Math.max(1, height);
  return ratio >= maxAspectRatio || ratio <= 1 / maxAspectRatio;
};

export const findFirstImageFile = (files: Iterable<File>) => {
  for (const file of files) {
    if (file.type.startsWith("image/") || (!file.type && /\.(?:avif|gif|heic|heif|jpe?g|png|webp)$/i.test(file.name))) {
      return file;
    }
  }

  return null;
};

export const prepareImageUpload = async <TImage extends LoadImageResult>({
  createObjectUrl,
  file,
  getLoadedImageStatus,
  loadImageFromUrl,
  maxAspectRatio,
  convertHeic,
  revokeObjectUrl,
}: PrepareImageUploadOptions<TImage>): Promise<PreparedImageUpload<TImage>> => {
  let url = createObjectUrl(file);
  let image: TImage;
  try {
    image = await loadImageFromUrl(url);
  } catch (error) {
    revokeObjectUrl(url);
    if (!/\.hei[cf]$/i.test(file.name) && !/^image\/hei[cf](?:-sequence)?$/i.test(file.type)) throw error;
    url = createObjectUrl(await convertHeic(file));
    try {
      image = await loadImageFromUrl(url);
    } catch (conversionError) {
      revokeObjectUrl(url);
      throw conversionError;
    }
  }
  const extremeRatio = isExtremeAspectRatio(
    image.naturalWidth || image.width,
    image.naturalHeight || image.height,
    maxAspectRatio,
  );

  return {
    image,
    status: getLoadedImageStatus(file.name, extremeRatio),
    url,
  };
};
