import { getCollection } from 'astro:content';
import menu from './assets/pg-menu.webp';
import menuFull from './assets/pg-menu-l.webp';
import catalogue from './assets/pg-cat.webp';
import catalogueFull from './assets/pg-cat-l.webp';
import voucher from './assets/pg-voucher.webp';
import voucherFull from './assets/pg-voucher-l.webp';
import bunting from './assets/pg-bunting.webp';
import buntingFull from './assets/pg-bunting-l.webp';

// The work without a case study: tiles on Playground, floors 5 to 8 of the lift.
export const extras = [
  { id: 'lapupgrade', name: 'LapUpgrade', tag: 'Service menu', tile: 'Service menu for itgeeks.my', lift: 'A service menu for itgeeks.my.', cover: menu, full: menuFull },
  { id: 'laptukar', name: 'LapTukar', tag: 'Catalogue', tile: 'Laptop trade-in catalogue for itgeeks.my', lift: 'A laptop trade-in catalogue for itgeeks.my.', cover: catalogue, full: catalogueFull },
  { id: 'cash-voucher', name: 'Cash Voucher', short: 'Vouchers', tag: 'Print design', tile: 'RM30 and RM50 vouchers for itgeeks.my', lift: 'RM30 and RM50 vouchers for itgeeks.my.', cover: voucher, full: voucherFull },
  { id: 'bunting', name: 'Bunting', tag: 'Vertical banners', tile: 'LapCycle and AISJ vertical banners', lift: 'Vertical banners for LapCycle and AISJ.', cover: bunting, full: buntingFull },
];

export const projects = (await getCollection('projects')).sort((a, b) => a.data.order - b.data.order);

export const floors = [
  ...projects.map(({ id, data }) => ({
    id,
    name: data.title,
    short: data.short ?? data.title,
    tag: data.tag,
    text: data.lift,
    pictures: data.pictures,
    href: `/work/${id}/`,
    link: 'Read the case study',
  })),
  ...extras.map(({ id, name, short = name, tag, lift, cover, full }) => ({
    id,
    name,
    short,
    tag,
    text: [lift],
    pictures: [cover, full],
    href: '/playground/',
    link: 'See it in full',
  })),
];
