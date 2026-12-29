// Atomic daily view and lifetime counter. The existing INSERT trigger records daily counts in the same transaction.
export function createViewRecorder(pool,clock=Date.now){
 return async(viewer,id)=>{
  const day=Math.floor(clock()/86400000)*86400000;
  const result=await pool.query(`WITH inserted AS (
  INSERT INTO video_view_windows(viewer_id,video_id,window_start)
  SELECT $1,v.id,$3 FROM videos v JOIN profiles creator ON creator.user_id=v.owner AND creator.status='active'
  JOIN profiles viewer ON viewer.user_id=$1 AND viewer.status='active'
  WHERE v.id=$2 AND v.owner<>$1 AND v.format='short' AND v.moderation_status='published'
  AND NOT EXISTS(SELECT 1 FROM user_blocks b WHERE (b.blocker_id=$1 AND b.blocked_id=v.owner) OR (b.blocker_id=v.owner AND b.blocked_id=$1))
  FOR UPDATE OF v
  ON CONFLICT DO NOTHING RETURNING video_id)
  UPDATE videos v SET views=v.views+1 FROM inserted i WHERE v.id=i.video_id RETURNING v.id`,[viewer,id,day]);
  if(!result.rowCount)return false;
  // The counter is already committed; cleanup failure must not obscure the result.
  try{await pool.query('DELETE FROM video_view_windows WHERE viewer_id=$1 AND window_start<$2',[viewer,day-86400000]);}catch{console.error('View window cleanup deferred');}
  return true;
 };
}
