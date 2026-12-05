import {test} from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
const css=readFileSync(new URL("../app/charcoal-workspace.css",import.meta.url),"utf8");
const palette=Object.fromEntries([...css.matchAll(/(--ir-[a-z-]+): (#[0-9a-f]{6});/g)].map(m=>[m[1],m[2]]));
const luminance=(hex)=>{const c=[1,3,5].map(i=>parseInt(hex.slice(i,i+2),16)/255).map(x=>x<=.04045?x/12.92:((x+.055)/1.055)**2.4);return .2126*c[0]+.7152*c[1]+.0722*c[2];};
const contrast=(a,b)=>{const l=[luminance(a),luminance(b)].sort((a,b)=>b-a);return (l[0]+.05)/(l[1]+.05);};
test("charcoal palette meets WCAG AA target for tested text pairs and control outlines",()=>{for(const text of ["--ir-text","--ir-subtle"])for(const bg of ["--ir-bg","--ir-surface","--ir-muted","--ir-raised"])assert.ok(contrast(palette[text],palette[bg])>=4.5,text+" on "+bg);assert.ok(contrast(palette["--ir-primary-text"],palette["--ir-primary-strong"])>=4.5);assert.ok(contrast(palette["--ir-accent-text"],palette["--ir-accent"])>=4.5);assert.ok(contrast(palette["--ir-control-border"],palette["--ir-surface"])>=3);for(const text of ["--ir-success","--ir-danger","--ir-warning","--ir-info"])assert.ok(contrast(palette[text],palette["--ir-surface"])>=4.5);});
