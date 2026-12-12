import { DRAWING_MAX_BYTES, parseDrawing } from "@/lib/drawing";
import { CALENDAR_SELECT, bucket, calendar, db, entry, fail, field, HttpError, json, owner, privateHeaders, photoVersion, user, validateOrigin, visibleEntry } from "@/lib/server";
import { canReadEntry, isReleased, newToken, normalizeEmail, tokenHash } from "@/lib/advent";
import { dateLabel, REACTION_OPTIONS } from "@/lib/advent";
import type { ReactionKind } from "@/lib/advent";
import type { CalRow, EntryRow } from "@/lib/server";
import { cleanDeletedCalendarPhotos } from "@/lib/calendar-deletion";
import { DEFAULT_TIME_ZONE, TIME_ZONE_HEADER, normalizeTimeZone, localYear } from "@/lib/time-zone";
export const dynamic = "force-dynamic";

async function handle(request: Request) {
  try {
    const url = new URL(request.url), p = url.pathname.split("/").filter(Boolean).slice(1);
    if (request.method !== "GET") validateOrigin(request);
    const u = await user(), now = Date.now();
    const timeZone = normalizeTimeZone(request.headers.get(TIME_ZONE_HEADER) ?? DEFAULT_TIME_ZONE);
    if (!timeZone) fail(400,"タイムゾーンを確認してください。");
    if (request.method === "GET" && p[0] === "state" && p.length === 1) {
      await cleanDeletedCalendarPhotos(u.id);
      const cals = await db().prepare(`${CALENDAR_SELECT} JOIN members m ON m.group_id=g.id WHERE m.user_id=? ORDER BY g.created_at DESC`).bind(u.id).all<CalRow>();
      const selected = url.searchParams.get("calendar"), c = selected ? await calendar(selected, u.id) : cals.results[0] ?? null;
      if (!c) return json({ user: u, calendars: [], calendar: null, members: [], entries: [], invitations: [], serverNow: now, timeZone });
      const [members, posts, invites, received, feedback] = await Promise.all([
        db().prepare("SELECT p.id,coalesce(nullif(m.nickname,''),p.name) AS name,CASE WHEN p.id=g.owner_id THEN 'owner' ELSE 'member' END AS role FROM people p JOIN members m ON m.user_id=p.id JOIN groups g ON g.id=m.group_id WHERE m.group_id=? ORDER BY m.joined_at,p.id").bind(c.groupId).all(),
        db().prepare("SELECT e.id,e.calendar_id AS calendarId,e.author_id AS authorId,e.day,e.title,e.description,e.object_key AS objectKey,e.mime,e.drawing,e.recipient_drawing AS recipientDrawing,e.updated_at AS updatedAt,e.feedback_version AS feedbackVersion,e.feedback_seen_version AS feedbackSeenVersion,c.year,EXISTS (SELECT 1 FROM openings po JOIN members pm ON pm.user_id=po.user_id AND pm.group_id=c.group_id WHERE po.entry_id=e.id AND po.user_id<>e.author_id) AS partnerOpened,CASE WHEN o.user_id IS NULL THEN 0 ELSE 1 END AS opened FROM entries e JOIN calendars c ON c.id=e.calendar_id LEFT JOIN openings o ON o.entry_id=e.id AND o.user_id=? WHERE e.calendar_id=? ORDER BY e.day,e.updated_at").bind(u.id, c.id).all<EntryRow>(),
        c.ownerId === u.id ? db().prepare("SELECT id,email,expires_at AS expiresAt,used_by AS usedBy,revoked FROM invitations WHERE group_id=? ORDER BY created_at DESC LIMIT 100").bind(c.groupId).all<{id:string;email:string;expiresAt:number;usedBy:string|null;revoked:number}>() : Promise.resolve({ results: [] }),
        db().prepare("SELECT h.entry_id AS entryId,'heart' AS kind FROM hearts h JOIN entries e ON e.id=h.entry_id WHERE e.calendar_id=? AND e.author_id=? UNION SELECT r.entry_id AS entryId,r.kind FROM photo_reactions r JOIN entries e ON e.id=r.entry_id WHERE e.calendar_id=? AND e.author_id=?").bind(c.id,u.id,c.id,u.id).all<{entryId:string;kind:ReactionKind}>(),
        db().prepare("WITH all_comments AS (SELECT id,entry_id,user_id,body,created_at FROM photo_comments UNION ALL SELECT id,entry_id,user_id,body,created_at FROM comments), ranked AS (SELECT *,row_number() OVER (PARTITION BY entry_id,user_id ORDER BY created_at DESC,id DESC) AS rn FROM all_comments) SELECT c.entry_id AS entryId FROM ranked c JOIN entries e ON e.id=c.entry_id WHERE e.calendar_id=? AND e.author_id=? AND c.user_id<>e.author_id AND c.rn=1 AND c.body<>''").bind(c.id,u.id).all<{entryId:string}>(),
      ]);
      return json({ user: u, calendars: cals.results, calendar: c, members: members.results, entries: posts.results.map(e => ({...visibleEntry(e,u.id,now,timeZone!),...(e.authorId===u.id?{receivedReactions:received.results.filter(r=>r.entryId===e.id).map(r=>r.kind),feedbackVersion:e.feedbackVersion,unreadFeedback:e.feedbackVersion>e.feedbackSeenVersion&&(e.recipientDrawing!=="null"||received.results.some(r=>r.entryId===e.id)||feedback.results.some(r=>r.entryId===e.id))}:{})})), invitations: invites.results.map(i => ({ id: i.id, email: i.email, expiresAt: i.expiresAt, used: !!i.usedBy, revoked: !!i.revoked })), serverNow: now, timeZone });
    }
    if (request.method === "POST" && p[0] === "groups" && p.length === 1) {
      const body = await request.json() as Record<string, unknown>, nickname = field(body.nickname, "ニックネーム", 24), year = localYear(now,timeZone!);
      const name = `${nickname}のアドベントカレンダー${year}`;
      const groupId = crypto.randomUUID(), id = crypto.randomUUID();
      await db().batch([
        db().prepare("INSERT INTO groups (id,name,owner_id,created_at) VALUES (?,?,?,?)").bind(groupId, name, u.id, now),
        db().prepare("INSERT INTO members (group_id,user_id,joined_at,nickname) VALUES (?,?,?,?)").bind(groupId, u.id, now,nickname),
        db().prepare("INSERT INTO calendars (id,group_id,year) VALUES (?,?,?)").bind(id, groupId, year),
      ]);
      return json({ id }, 201);
    }
    if (request.method === "POST" && p[0] === "calendars" && p.length === 3 && p[2] === "name") {
      const c=await calendar(p[1],u.id),body=await request.json() as Record<string,unknown>;
      if(typeof body.name!=="string"||body.name.trim().length>100)fail(400,"カレンダー名は100文字以内で入力してください。");
      const name=(body.name as string).trim()||null;
      await db().prepare("UPDATE calendars SET custom_name=? WHERE id=?").bind(name,c.id).run();
      return json({ok:true});
    }
    if(request.method==="DELETE"&&p[0]==="calendars"&&p.length===2){
      const c=await calendar(p[1],u.id);
      if(c.ownerId!==u.id)fail(403,"カレンダーを削除できるのは作成者だけです。");
      const body=await request.json() as Record<string,unknown>;
      if(body.confirm!==true||typeof body.confirmationName!=="string"||body.confirmationName!==c.name)fail(400,"削除するカレンダー名を正確に入力し、確認にチェックしてください。");
      const guard=`EXISTS (SELECT 1 FROM (${CALENDAR_SELECT}) target WHERE target.id=? AND target.ownerId=? AND target.name=?)`;
      const guarded=(sql:string,...values:unknown[])=>db().prepare(sql+guard).bind(...values,c.id,u.id,body.confirmationName);
      const statements=[guarded("INSERT OR IGNORE INTO calendar_deletion_jobs (calendar_id,owner_id,created_at) SELECT ?,?,? WHERE ",c.id,u.id,now)];
      for(const table of ["openings","hearts","comments","photo_reactions","photo_comments"]){
        statements.push(guarded(`DELETE FROM ${table} WHERE entry_id IN (SELECT id FROM entries WHERE calendar_id=?) AND `,c.id));
      }
      statements.push(guarded("DELETE FROM entries WHERE calendar_id=? AND ",c.id));
      const deletedIndex=statements.length;
      statements.push(guarded("DELETE FROM calendars WHERE id=? AND ",c.id));
      // Older groups may contain other calendars; keep their membership and invites.
      statements.push(db().prepare("DELETE FROM invitations WHERE group_id=? AND NOT EXISTS (SELECT 1 FROM calendars WHERE group_id=?)").bind(c.groupId,c.groupId));
      statements.push(db().prepare("DELETE FROM members WHERE group_id=? AND NOT EXISTS (SELECT 1 FROM calendars WHERE group_id=?)").bind(c.groupId,c.groupId));
      statements.push(db().prepare("DELETE FROM groups WHERE id=? AND owner_id=? AND NOT EXISTS (SELECT 1 FROM calendars WHERE group_id=?)").bind(c.groupId,u.id,c.groupId));
      const result=await db().batch(statements);
      if(!result[deletedIndex].meta.changes)fail(409,"カレンダー名が変更されました。設定を開き直して確認してください。");
      await cleanDeletedCalendarPhotos(u.id);
      return json({ok:true});
    }
    if (request.method === "POST" && p[0] === "nickname" && p.length === 1) {
      const body=await request.json() as Record<string,unknown>;
      const c=await calendar(field(body.calendarId,"カレンダー",100),u.id);
      const nickname=field(body.nickname,"ニックネーム",24);
      await db().prepare("UPDATE members SET nickname=? WHERE group_id=? AND user_id=?").bind(nickname,c.groupId,u.id).run();
      return json({ok:true});
    }
    if (request.method === "POST" && p[0] === "invitations" && p.length === 1) {
      const body = await request.json() as Record<string, unknown>, groupId = field(body.groupId, "グループ", 100);
      await owner(groupId, u.id);
      const seats=await db().prepare("SELECT count(*) AS n FROM members WHERE group_id=?").bind(groupId).first<{n:number}>();
      if((seats?.n??0)>=2)fail(409,"このカレンダーは2人まで共有できます。");
      const email = normalizeEmail(field(body.email, "メールアドレス", 254));
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) fail(400, "正しいメールアドレスを入力してください。");
      const exists = await db().prepare("SELECT p.id FROM members m JOIN people p ON p.id=m.user_id WHERE m.group_id=? AND p.email=?").bind(groupId,email).first();
      if (exists) fail(409, "この方はすでに参加しています。");
      const count = await db().prepare("SELECT count(*) AS n FROM invitations WHERE group_id=? AND created_at>?").bind(groupId,now-86400000).first<{n:number}>();
      if ((count?.n ?? 0) >= 30) fail(429,"本日の招待数の上限に達しました。明日もう一度お試しください。");
      const token = newToken(), id = crypto.randomUUID(), expiresAt = now + 7 * 86400000;
      await db().batch([
        db().prepare("UPDATE invitations SET revoked=1 WHERE group_id=? AND used_by IS NULL").bind(groupId),
        db().prepare("INSERT INTO invitations (id,group_id,email,token_hash,expires_at,created_at,revoked) VALUES (?,?,?,?,?,?,0)").bind(id,groupId,email,await tokenHash(token),expiresAt,now),
      ]);
      return json({ id, url: `${url.origin}/?invite=${token}`, expiresAt }, 201);
    }
    if (request.method === "DELETE" && p[0] === "invitations" && p.length === 2) {
      const inv = await db().prepare("SELECT group_id AS groupId FROM invitations WHERE id=?").bind(p[1]).first<{groupId:string}>();
      if (!inv) return fail(404,"招待が見つかりません。");
      await owner(inv.groupId,u.id);
      await db().prepare("UPDATE invitations SET revoked=1 WHERE id=?").bind(p[1]).run();
      return json({ ok: true });
    }
    if (request.method === "POST" && p[0] === "join" && p.length === 1) {
      const body = await request.json() as Record<string,unknown>, token = field(body.token,"招待コード",128), hash = await tokenHash(token), nickname=field(body.nickname,"ニックネーム",24);
      const inv = await db().prepare("SELECT id,group_id AS groupId,email,expires_at AS expiresAt,used_by AS usedBy,revoked FROM invitations WHERE token_hash=?").bind(hash).first<{id:string;groupId:string;email:string;expiresAt:number;usedBy:string|null;revoked:number}>();
      if (!inv || inv.revoked || inv.expiresAt <= now || (inv.usedBy && inv.usedBy !== u.id)) return fail(410,"この招待は期限切れか無効です。主催者に再発行をお願いしてください。");
      if (inv.email !== u.email) fail(403,"招待先とログイン中のメールアドレスが異なります。招待されたメールアドレスのアカウントでログインしてください。");
      const membership=await db().prepare("SELECT 1 AS ok FROM members WHERE group_id=? AND user_id=?").bind(inv.groupId,u.id).first();
      const capacity=await db().prepare("SELECT count(*) AS n FROM members WHERE group_id=?").bind(inv.groupId).first<{n:number}>();
      if(!membership&&(capacity?.n??0)>=2)fail(409,"このカレンダーにはすでに2人が参加しています。");
      await db().batch([
        db().prepare("INSERT OR IGNORE INTO members (group_id,user_id,joined_at,nickname) SELECT group_id,?,?,? FROM invitations WHERE id=? AND token_hash=? AND revoked=0 AND expires_at>? AND email=? AND (used_by IS NULL OR used_by=?) AND ((SELECT count(*) FROM members WHERE group_id=invitations.group_id)<2 OR EXISTS (SELECT 1 FROM members WHERE group_id=invitations.group_id AND user_id=?))").bind(u.id,now,nickname,inv.id,hash,now,u.email,u.id,u.id),
        db().prepare("UPDATE invitations SET used_by=? WHERE id=? AND revoked=0 AND expires_at>? AND email=? AND (used_by IS NULL OR used_by=?) AND EXISTS (SELECT 1 FROM members WHERE group_id=invitations.group_id AND user_id=?)").bind(u.id,inv.id,now,u.email,u.id,u.id),
      ]);
      const m = await db().prepare("SELECT 1 AS ok FROM members WHERE group_id=? AND user_id=?").bind(inv.groupId,u.id).first();
      if (!m) fail(409,"参加できませんでした。主催者に参加状況をご確認ください。");
      const c = await db().prepare("SELECT id FROM calendars WHERE group_id=? ORDER BY year DESC LIMIT 1").bind(inv.groupId).first<{id:string}>();
      return json({ id: c!.id });
    }
    if (request.method === "POST" && p[0] === "entries" && p.length === 1) {
      if (Number(request.headers.get("content-length") || 0) > 10 * 1024 * 1024) fail(413,"写真のサイズが大きすぎます。8MB以下の画像を選んでください。");
      const form = await request.formData(), calendarId = field(form.get("calendarId"),"カレンダー",100);
      await calendar(calendarId,u.id);
      const day = Number(form.get("day"));
      if (!Number.isInteger(day) || day < 1 || day > 24) fail(400,"日付は12月1〜24日から選んでください。");
      const title = field(form.get("title"),"タイトル",80), rawDescription = form.get("description"), description = typeof rawDescription === "string" ? rawDescription.trim() : "";
      if (description.length > 2000) fail(400,"説明は2000文字以内で入力してください。");
      const old = await db().prepare("SELECT id,object_key AS objectKey,mime,drawing FROM entries WHERE calendar_id=? AND author_id=? AND day=?").bind(calendarId,u.id,day).first<{id:string;objectKey:string;mime:string;drawing:string}>();
      const photo = form.get("photo"), rawDrawing=form.get("drawing");
      let drawing:string;
      if(rawDrawing!==null){
        if(typeof rawDrawing!=="string"||rawDrawing.length>DRAWING_MAX_BYTES)fail(400,"落書きのサイズが大きすぎます。");
        try{drawing=JSON.stringify(parseDrawing(JSON.parse(rawDrawing as string)));}catch(error){fail(400,error instanceof SyntaxError?"落書きの形式が正しくありません。":error instanceof Error?error.message:"落書きを確認してください。");}
      }else drawing=photo instanceof File&&photo.size>0?"null":old?.drawing??"null";
      let objectKey = old?.objectKey, mime = old?.mime, uploaded: string | null = null;
      if (photo instanceof File && photo.size > 0) {
        if (photo.size > 8 * 1024 * 1024) fail(413,"写真は8MB以下にしてください。");
        const bytes = new Uint8Array(await photo.arrayBuffer());
        const jpeg = bytes[0]===0xff && bytes[1]===0xd8 && bytes[2]===0xff, png = [137,80,78,71,13,10,26,10].every((v,i)=>bytes[i]===v), webp = new TextDecoder().decode(bytes.slice(0,4))==="RIFF" && new TextDecoder().decode(bytes.slice(8,12))==="WEBP";
        if (!jpeg && !png && !webp) fail(400,"JPEG・PNG・WebP形式の画像を選んでください。");
        mime = jpeg ? "image/jpeg" : png ? "image/png" : "image/webp";
        objectKey = `photos/${calendarId}/${u.id}/${crypto.randomUUID()}`;
        await bucket().put(objectKey,bytes,{ httpMetadata: { contentType: mime } }); uploaded = objectKey;
      }
      if (!objectKey || !mime) return fail(400,"写真を1枚選んでください。");
      try { await db().prepare("INSERT INTO entries (id,calendar_id,author_id,day,title,description,object_key,mime,drawing,updated_at) VALUES (?,?,?,?,?,?,?,?,?,?) ON CONFLICT(calendar_id,author_id,day) DO UPDATE SET title=excluded.title,description=excluded.description,object_key=excluded.object_key,mime=excluded.mime,drawing=CASE WHEN ? THEN excluded.drawing ELSE entries.drawing END,recipient_drawing=CASE WHEN ? THEN 'null' ELSE entries.recipient_drawing END,updated_at=excluded.updated_at").bind(old?.id ?? crypto.randomUUID(),calendarId,u.id,day,title,description,objectKey,mime,drawing!,now,(rawDrawing!==null||uploaded!==null)?1:0,uploaded!==null?1:0).run(); }
      catch (error) { if (uploaded) await bucket().delete(uploaded); throw error; }
      if (uploaded && old?.objectKey && old.objectKey!==uploaded) await bucket().delete(old.objectKey).catch(()=>{});
      return json({ ok: true }, old ? 200 : 201);
    }
    if (request.method === "DELETE" && p[0] === "entries" && p.length === 2) {
      const e = await entry(p[1],u.id);
      if (e.authorId!==u.id) fail(403,"自分の写真のみ削除できます。");
      await db().batch([db().prepare("DELETE FROM openings WHERE entry_id=?").bind(e.id),db().prepare("DELETE FROM entries WHERE id=? AND author_id=?").bind(e.id,u.id)]);
      await bucket().delete(e.objectKey).catch(()=>{}); return json({ ok:true });
    }
    if (request.method === "POST" && p[0] === "entries" && p[2] === "open" && p.length === 3) {
      const e = await entry(p[1],u.id);
      if (!e.opened && !isReleased(e.year,e.day,now,timeZone!) && e.authorId!==u.id) fail(403,`${e.year}年${dateLabel(e.day)} 0:00（${timeZone}）から開封できます。`);
      await db().prepare("INSERT OR IGNORE INTO openings (entry_id,user_id,opened_at) VALUES (?,?,?)").bind(e.id,u.id,now).run();
      return json(visibleEntry({ ...e, opened:1 },u.id,now,timeZone!));
    }
    if(request.method==="POST"&&p[0]==="entries"&&p[2]==="drawing"&&p.length===3){
      const e=await entry(p[1],u.id),mine=e.authorId===u.id;
      if(!canReadEntry(mine,!!e.opened))fail(403,"写真を開封してから落書きしてください。");
      if(Number(request.headers.get("content-length")||0)>DRAWING_MAX_BYTES+1024)fail(400,"落書きのサイズが大きすぎます。");
      const raw=await request.text();if(raw.length>DRAWING_MAX_BYTES+1024)fail(400,"落書きのサイズが大きすぎます。");
      const body=JSON.parse(raw) as {drawing?:unknown;photoVersion?:unknown};
      if(!body||typeof body!=="object"||typeof body.photoVersion!=="string"||body.photoVersion!==photoVersion(e.objectKey))fail(409,"写真が変更されました。開き直してから落書きしてください。");
      let drawing="null";
      try{drawing=JSON.stringify(parseDrawing(body.drawing));}catch(error){fail(400,error instanceof Error?error.message:"落書きの形式が正しくありません。");}
      // The authenticated viewer's role chooses the writable layer, never a request field.
      const column=mine?"drawing":"recipient_drawing";
      const result=await db().prepare(`UPDATE entries SET ${column}=?,feedback_version=feedback_version+CASE WHEN ${column}<>? AND ?=1 AND ?=1 THEN 1 ELSE 0 END WHERE id=? AND object_key=?`).bind(drawing!,drawing!,!mine?1:0,drawing!=="null"?1:0,e.id,e.objectKey).run();
      if(!result.meta.changes)fail(409,"写真が変更されました。開き直してから落書きしてください。");
      return json(visibleEntry(await entry(e.id,u.id),u.id,now,timeZone!));
    }
    if(request.method==="POST"&&p[0]==="entries"&&p[2]==="feedback-read"&&p.length===3){
      const e=await entry(p[1],u.id);
      if(e.authorId!==u.id)fail(403,"自分の写真の反応のみ確認できます。");
      const body=await request.json() as {version?:unknown};
      if(typeof body.version!=="number"||!Number.isSafeInteger(body.version)||body.version<0||body.version>e.feedbackVersion)fail(400,"確認する反応が無効です。");
      // Acknowledge only the version actually fetched; later arrivals stay unread.
      await db().prepare("UPDATE entries SET feedback_seen_version=max(feedback_seen_version,?) WHERE id=? AND author_id=?").bind(body.version,e.id,u.id).run();
      return json({ok:true});
    }
    if (p[0] === "entries" && p.length >= 3 && ["reactions","heart","reaction","comments"].includes(p[2])) {
      const e = await entry(p[1],u.id);
      if (!canReadEntry(e.authorId===u.id,!!e.opened)) fail(403,"写真を開封してから操作してください。");
      if (request.method === "GET" && p[2] === "reactions" && p.length === 3) {
        const before = url.searchParams.get("before");
        let cursor:{id:string;createdAt:number}|null=null;
        if(before){
          cursor=await db().prepare("SELECT id,created_at AS createdAt FROM (SELECT id,entry_id,created_at FROM photo_comments UNION ALL SELECT id,entry_id,created_at FROM comments) WHERE id=? AND entry_id=? LIMIT 1").bind(before,e.id).first();
          if(!cursor)fail(400,"コメントの位置が無効です。");
        }
        // Keep the latest comment per person across both historical stores.
        const commentSql="WITH all_comments AS (SELECT id,entry_id,user_id,body,created_at FROM photo_comments UNION ALL SELECT id,entry_id,user_id,body,created_at FROM comments), ranked AS (SELECT *,row_number() OVER (PARTITION BY entry_id,user_id ORDER BY created_at DESC,id DESC) AS rn FROM all_comments) SELECT c.id,c.user_id AS userId,coalesce(nullif(m.nickname,''),p.name) AS name,c.body,c.created_at AS createdAt FROM ranked c JOIN people p ON p.id=c.user_id JOIN entries re ON re.id=c.entry_id JOIN calendars rc ON rc.id=re.calendar_id JOIN members m ON m.group_id=rc.group_id AND m.user_id=c.user_id WHERE c.entry_id=? AND c.rn=1 AND c.body<>'' AND c.user_id<>re.author_id";
        const commentQuery=cursor?db().prepare(commentSql+" AND (c.created_at<? OR (c.created_at=? AND c.id<?)) ORDER BY c.created_at DESC,c.id DESC LIMIT 51").bind(e.id,cursor.createdAt,cursor.createdAt,cursor.id):db().prepare(commentSql+" ORDER BY c.created_at DESC,c.id DESC LIMIT 51").bind(e.id);
        const [count,liked,rows,emotions]=await Promise.all([
          db().prepare("SELECT count(*) AS n FROM hearts WHERE entry_id=?").bind(e.id).first<{n:number}>(),
          db().prepare("SELECT 1 AS ok FROM hearts WHERE entry_id=? AND user_id=?").bind(e.id,u.id).first(),
          commentQuery.all(),
          db().prepare("SELECT kind,count(*) AS n,max(CASE WHEN user_id=? THEN 1 ELSE 0 END) AS selected FROM photo_reactions WHERE entry_id=? GROUP BY kind").bind(u.id,e.id).all<{kind:ReactionKind;n:number;selected:number}>(),
        ]);
        const counts=Object.fromEntries(REACTION_OPTIONS.map(option=>[option.kind,option.kind==="heart"?count?.n??0:emotions.results.find(r=>r.kind===option.kind)?.n??0]));
        const selected=REACTION_OPTIONS.filter(option=>option.kind==="heart"?!!liked:!!emotions.results.find(r=>r.kind===option.kind)?.selected).map(option=>option.kind);
        const page=rows.results.slice(0,50);
        return json({heartCount:count?.n??0,liked:!!liked,counts,selected,comments:page.reverse(),nextCursor:rows.results.length>50?page[0].id:null,...(e.authorId===u.id?{feedbackVersion:e.feedbackVersion,recipientDrawing:JSON.parse(e.recipientDrawing)}:{})});
      }
      if (request.method === "POST" && p[2] === "reaction" && p.length === 3) {
        if(e.authorId===u.id)fail(400,"自分の写真にはリアクションできません。");
        const body=await request.json() as {kind?:unknown;active?:unknown};
        if(typeof body.active!=="boolean" || !REACTION_OPTIONS.some(option=>option.kind===body.kind))fail(400,"リアクションが無効です。");
        const kind=body.kind as ReactionKind;
        if(kind==="heart"){
          // Keep existing hearts and the original heart API compatible.
          if(body.active)await db().batch([db().prepare("UPDATE entries SET feedback_version=feedback_version+1 WHERE id=? AND NOT EXISTS (SELECT 1 FROM hearts WHERE entry_id=? AND user_id=?)").bind(e.id,e.id,u.id),db().prepare("INSERT OR IGNORE INTO hearts (entry_id,user_id,created_at) VALUES (?,?,?)").bind(e.id,u.id,now)]);
          else await db().prepare("DELETE FROM hearts WHERE entry_id=? AND user_id=?").bind(e.id,u.id).run();
        }else if(body.active){
          await db().batch([db().prepare("UPDATE entries SET feedback_version=feedback_version+1 WHERE id=? AND NOT EXISTS (SELECT 1 FROM photo_reactions WHERE entry_id=? AND user_id=? AND kind=?)").bind(e.id,e.id,u.id,kind),db().prepare("INSERT OR IGNORE INTO photo_reactions (entry_id,user_id,kind,created_at) VALUES (?,?,?,?)").bind(e.id,u.id,kind,now)]);
        }else{
          await db().prepare("DELETE FROM photo_reactions WHERE entry_id=? AND user_id=? AND kind=?").bind(e.id,u.id,kind).run();
        }
        return json({ok:true});
      }
      if (request.method === "POST" && p[2] === "heart" && p.length === 3) {
        if(e.authorId===u.id)fail(400,"自分の写真にハートは付けられません。");
        const body=await request.json() as {liked?:unknown};
        if(typeof body.liked!=="boolean")fail(400,"設定値が無効です。");
        if(body.liked)await db().batch([db().prepare("UPDATE entries SET feedback_version=feedback_version+1 WHERE id=? AND NOT EXISTS (SELECT 1 FROM hearts WHERE entry_id=? AND user_id=?)").bind(e.id,e.id,u.id),db().prepare("INSERT OR IGNORE INTO hearts (entry_id,user_id,created_at) VALUES (?,?,?)").bind(e.id,u.id,now)]);
        else await db().prepare("DELETE FROM hearts WHERE entry_id=? AND user_id=?").bind(e.id,u.id).run();
        return json({ok:true});
      }
      if (request.method === "POST" && p[2] === "comments" && p.length === 3) {
        if(e.authorId===u.id)fail(400,"自分の写真には説明文を編集してください。");
        const body=await request.json() as {body?:unknown}, text=field(body.body,"コメント",500);
        const recent=await db().prepare("SELECT count(*) AS n FROM (SELECT user_id,created_at FROM comments UNION ALL SELECT user_id,created_at FROM photo_comments) WHERE user_id=? AND created_at>?").bind(u.id,now-60000).first<{n:number}>();
        if((recent?.n??0)>=20)fail(429,"少し待ってから投稿してください。");
        await db().batch([
          db().prepare("UPDATE entries SET feedback_version=feedback_version+1 WHERE id=? AND coalesce((SELECT body FROM (SELECT id,entry_id,user_id,body,created_at FROM photo_comments UNION ALL SELECT id,entry_id,user_id,body,created_at FROM comments) WHERE entry_id=? AND user_id=? ORDER BY created_at DESC,id DESC LIMIT 1),'')<>?").bind(e.id,e.id,u.id,text),
          db().prepare("INSERT INTO photo_comments (id,entry_id,user_id,body,created_at) VALUES (?,?,?,?,?) ON CONFLICT(entry_id,user_id) DO UPDATE SET body=excluded.body,created_at=excluded.created_at").bind(crypto.randomUUID(),e.id,u.id,text,now),
        ]);
        return json({ok:true},201);
      }
      if(request.method === "DELETE" && p[2] === "comments" && p.length === 4){
        const comment=await db().prepare("SELECT user_id AS userId FROM (SELECT id,entry_id,user_id FROM photo_comments UNION ALL SELECT id,entry_id,user_id FROM comments) WHERE id=? AND entry_id=? LIMIT 1").bind(p[3],e.id).first<{userId:string}>();
        if(!comment)fail(404,"コメントが見つかりません。");
        if(comment!.userId!==u.id)fail(403,"自分のコメントのみ削除できます。");
        // An empty latest record prevents older legacy comments from reappearing.
        await db().prepare("INSERT INTO photo_comments (id,entry_id,user_id,body,created_at) VALUES (?,?,?,?,?) ON CONFLICT(entry_id,user_id) DO UPDATE SET body=excluded.body,created_at=excluded.created_at").bind(crypto.randomUUID(),e.id,u.id,"",now).run();
        return json({ok:true});
      }
    }
    if (request.method === "GET" && p[0] === "photos" && p.length === 2) {
      const e = await entry(p[1],u.id);
      if (!canReadEntry(e.authorId===u.id,!!e.opened)) fail(403,"この思い出はまだ開封されていません。");
      const photo = await bucket().get(e.objectKey);
      if (!photo) return fail(404,"写真が見つかりません。");
      return new Response(photo.body,{headers:{...privateHeaders,"Content-Type":e.mime,"Content-Disposition":"inline; filename=memory","Cross-Origin-Resource-Policy":"same-origin"}});
    }
    return fail(404,"ページが見つかりません。");
  } catch (error) {
    if (error instanceof HttpError) return json({ error:error.message },error.status);
    if (error instanceof SyntaxError) return json({ error:"入力内容を確認してください。" },400);
    console.error("Advent request failed:",error instanceof Error ? error.message : "Unknown error");
    return json({error:"処理を完了できませんでした。少し待ってから、もう一度お試しください。"},500);
  }
}
export const GET = handle;
export const POST = handle;
export const DELETE = handle;
