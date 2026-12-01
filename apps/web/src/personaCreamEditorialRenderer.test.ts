import {it,expect} from 'vitest';
import {creamPhotoCrop,creamEditorialRubric} from './personaCreamEditorialRenderer';
it('keeps the catalogued coin inside a landscape photographic window without stretching',()=>{
 const center=creamPhotoCrop(1122,1402,952,600),focused=creamPhotoCrop(1122,1402,952,600,{x:.8,y:.8});
 expect(center.y+center.height).toBeLessThan(1200);
 expect(focused.y).toBeLessThan(1000);expect(focused.y+focused.height).toBeGreaterThanOrEqual(1220);
 expect(focused.width/focused.height).toBeCloseTo(952/600,6);
 expect(focused.x).toBeGreaterThanOrEqual(0);expect(focused.y+focused.height).toBeLessThanOrEqual(1402);
});
it('refuses invalid crop metadata and keeps landscape sources bounded',()=>{
 expect(()=>creamPhotoCrop(0,100,952,600)).toThrow();expect(()=>creamPhotoCrop(100,100,952,600,{x:NaN,y:.5})).toThrow();
 const crop=creamPhotoCrop(1920,1080,952,600);expect(crop.x).toBeGreaterThanOrEqual(0);expect(crop.x+crop.width).toBeLessThanOrEqual(1920);
 expect(creamEditorialRubric('Работа композитора')).toBe('КИНО И МУЗЫКА');
});

it('keeps existing Cream panels while allowing an explicit light editorial revision',async()=>{
 const {creamUsesDarkPanel}=await import('./personaCreamEditorialRenderer');const slide={id:'test',text:'Заголовок',visual:'text' as const,photoDirection:''};
 expect(creamUsesDarkPanel(slide,0,3)).toBe(true);expect(creamUsesDarkPanel({...slide,creamPanel:'light'},0,3)).toBe(false);expect(creamUsesDarkPanel(slide,2,3)).toBe(false);
});
