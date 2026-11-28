import { bucket, db } from "./server";

// Persist cleanup work with the deletion so a storage outage cannot lose it.
export async function cleanDeletedCalendarPhotos(ownerId:string){
  const jobs=await db().prepare("SELECT calendar_id AS id FROM calendar_deletion_jobs WHERE owner_id=? ORDER BY created_at LIMIT 3").bind(ownerId).all<{id:string}>();
  for(const job of jobs.results){
    try{
      for(let page=0;page<10;page++){
        const files=await bucket().list({prefix:`photos/${job.id}/`,limit:1000});
        if(files.objects.length)await bucket().delete(files.objects.map(file=>file.key));
        if(!files.truncated){await db().prepare("DELETE FROM calendar_deletion_jobs WHERE calendar_id=? AND owner_id=?").bind(job.id,ownerId).run();break;}
      }
    }catch(error){console.error("Calendar photo cleanup will retry",error instanceof Error?error.message:"Storage unavailable");}
  }
}
