export const GROUP_LIMIT=20, WAITLIST_LIMIT=100;
export const normalizedEmail=value=>String(value??'').trim().toLowerCase();
export const validEmail=email=>typeof email==='string'&&email.length<=254&&email.length>=3&&/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)&& !/[\x00-\x1f\x7f]/.test(email);
export const meaningfulName=value=>{const name=String(value||'').trim();return name.length>=3&&!/^(a definir|a confirmar|não definido|vertice labs|vértice labs|vértice|vertice)$/iu.test(name);};
export const waitlistOpen=settings=>!!(Number(settings?.waitlist_open)===1&&meaningfulName(settings?.responsible_name));
export const remainingSlots=(fixed,dynamic)=>Math.max(0,GROUP_LIMIT-new Set([...fixed,...dynamic]).size);
