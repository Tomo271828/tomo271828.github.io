export const maxImageDataLength = 33000;
export function checkImageFile(file) {
  if(!['image/png','image/jpeg'].includes(file.type)) throw new Error('PNGまたはJPG画像を選択してください。');
  if(file.size>10*1024*1024) throw new Error('画像は10MB以下にしてください。');
}
// Only raster pixels are preserved. Filenames, metadata and original files are not stored.
export async function prepareImage(file) {
  checkImageFile(file);
  const bitmap=await createImageBitmap(file);
  try {
    if(!bitmap.width||!bitmap.height||bitmap.width*bitmap.height>40000000) throw new Error('画像の寸法が大きすぎるか不正です。');
    const canvas=document.createElement('canvas');
    for(const dimension of [900,720,540,320]) {
      const scale=Math.min(1,dimension/Math.max(bitmap.width,bitmap.height));
      canvas.width=Math.max(1,Math.round(bitmap.width*scale));canvas.height=Math.max(1,Math.round(bitmap.height*scale));
      const ctx=canvas.getContext('2d');if(!ctx) throw new Error('画像の変換を利用できません。');
      ctx.fillStyle='#fff';ctx.fillRect(0,0,canvas.width,canvas.height);ctx.drawImage(bitmap,0,0,canvas.width,canvas.height);
      for(const quality of [.85,.7,.55,.4,.25,.1]) {
        const data=canvas.toDataURL('image/jpeg',quality);
        if(data.startsWith('data:image/jpeg;base64,')&&data.length<=maxImageDataLength) return data;
      }
    }
    throw new Error('画像を保存サイズまで縮小できませんでした。小さい画像を選択してください。');
  }finally{bitmap.close();}
}
