export interface UploadedImageResult {
  storage_path: string;
  public_url: string;
}

export async function uploadToCloudinary(file: File): Promise<UploadedImageResult> {
  const cloudName = import.meta.env.VITE_CLOUDINARY_CLOUD_NAME;
  const uploadPreset = import.meta.env.VITE_CLOUDINARY_UPLOAD_PRESET;

  if (!cloudName || !uploadPreset || cloudName === 'your-cloud-name') {
    throw new Error('Cloudinary is not configured in frontend/.env');
  }

  const formData = new FormData();
  formData.append('file', file);
  formData.append('upload_preset', uploadPreset);

  const res = await fetch(`https://api.cloudinary.com/v1_1/${cloudName}/image/upload`, {
    method: 'POST',
    body: formData,
  });

  if (!res.ok) {
    throw new Error('Image upload to Cloudinary failed');
  }

  const data = (await res.json()) as { public_id: string; secure_url: string };
  return {
    storage_path: data.public_id,
    public_url: data.secure_url,
  };
}
