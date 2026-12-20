// Compresses downloaded models, textures and paintings. Usage: node pack-assets.mjs <download folder> <output folder>
import fs from 'node:fs'; import sharp from 'sharp';
import { NodeIO } from '@gltf-transform/core'; import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { dedup, weld, simplify, textureCompress, prune, flatten, join, meshopt, unpartition } from '@gltf-transform/functions';
import { MeshoptSimplifier, MeshoptEncoder, MeshoptDecoder } from 'meshoptimizer';
const [D, O] = process.argv.slice(2);
await MeshoptEncoder.ready; await MeshoptSimplifier.ready;
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.encoder': MeshoptEncoder, 'meshopt.decoder': MeshoptDecoder });
const big = new Set('marble_bust_01 horse_statue_01 gothic_statue concrete_cat_statue lion_head bull_head Chandelier_03 vintage_grandfather_clock_01 kite_shield'.split(' '));
const skip = new Set('fancy_picture_frame_01 hanging_picture_frame_01 vintage_telephone_wall_clock'.split(' '));
for (const m of fs.readdirSync(D + '/m')) {
  if (skip.has(m)) continue;
  const doc = await io.read(`${D}/m/${m}/${m}.gltf`);
  const tris = doc.getRoot().listMeshes().flatMap(x => x.listPrimitives()).reduce((a, p) => a + (p.getIndices() ? p.getIndices().getCount() : p.getAttribute('POSITION').getCount()) / 3, 0);
  const want = big.has(m) ? 14000 : 6000, size = big.has(m) ? 1024 : 768;
  await doc.transform(dedup(), flatten(), join(), weld(), ...(tris > want ? [simplify({ simplifier: MeshoptSimplifier, ratio: want / tris, error: 0.004 })] : []),
    textureCompress({ encoder: sharp, targetFormat: 'webp', slots: /baseColor|emissive/, resize: [size, size], quality: 82 }),
    textureCompress({ encoder: sharp, targetFormat: 'webp', slots: /normal/, resize: [size, size], quality: 86 }),
    textureCompress({ encoder: sharp, targetFormat: 'webp', slots: /metallic|occlusion/, resize: [512, 512], quality: 78 }),
    prune(), meshopt({ encoder: MeshoptEncoder, level: 'medium' }), unpartition());
  const bin = await io.writeBinary(doc); fs.writeFileSync(`${O}/${m}.glb`, bin);
  console.log(m, Math.round(tris), (bin.length / 1024 | 0) + 'K');
}
if (process.argv[4] !== "models") for (const t of 'floor_tiles_06 herringbone_parquet rectangular_parquet marble_01 painted_plaster_wall wooden_panels dark_paneled_wood floral_jacquard velour_velvet'.split(' '))
  for (const k of ['col', 'nor', 'rough']) {
    const f = `${D}/t/${t}_${k}.jpg`; if (!fs.existsSync(f)) { console.log('missing', f); continue; }
    await sharp(f).resize(1024, 1024, { fit: 'fill' }).webp({ quality: k === 'nor' ? 86 : 80 }).toFile(`${O}/t_${t}_${k}.webp`);
  }
if (process.argv[4] === "models") process.exit();
const P = JSON.parse(fs.readFileSync(D + '/p.json')), keep = [11, 862, 864, 889, 24684, 21682, 44065, 57048, 57050, 60755, 66042, 68792, 69003, 80607, 87467, 88632, 89043, 90048, 94840, 120163, 109938, 27992, 16568, 181777, 40652, 14650, 180711, 182381], meta = [];
for (const id of keep) {
  const a = P.find(p => p.id === id), i = await sharp(`${D}/p/${id}.jpg`).resize(900, 900, { fit: 'inside' }).webp({ quality: 78 }).toFile(`${O}/p_${id}.webp`);
  meta.push({ id, w: i.width, h: i.height, title: a.title, artist: a.artist_title, date: a.date_display });
}
fs.writeFileSync(O + '/paintings.json', JSON.stringify(meta));
