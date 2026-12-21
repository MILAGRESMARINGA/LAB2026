-- The historical cohort reader has a separate immutable plan and score ledger.
-- Do not enable until released with an authenticated reader interface and
-- a verified adapter to PERSONAL/GLOBAL scoring. V1/V2 are left untouched.
begin;

create table lab_cup.reading_cohort_plan (
 plan_id text not null check(plan_id='historica-2027-v1'),
 stage_number smallint not null check(stage_number between 1 and 365),
 slot smallint not null check(slot between 1 and 4),
 chapter_id text not null check(chapter_id ~ '^[0-9]{1,2}:[0-9]{1,3}$'),
 primary key (plan_id,stage_number,slot),
 unique (plan_id,chapter_id)
);
alter table lab_cup.reading_cohort_plan enable row level security;
revoke all on lab_cup.reading_cohort_plan from public,anon,authenticated;

-- Generated from src/domain/historical-plan-2027.json, in display slot order.
insert into lab_cup.reading_cohort_plan(plan_id,stage_number,slot,chapter_id)
 select 'historica-2027-v1', d.stage_number, s.slot, s.chapter_id
 from (values
  (1,'1:1,19:1,43:1'),
  (2,'1:2,19:2,43:2'),
  (3,'1:3,19:3,43:3'),
  (4,'1:4,1:5,19:4,43:4'),
  (5,'1:6,1:7,19:5,43:5'),
  (6,'1:8,1:9,19:6,43:6'),
  (7,'1:10,1:11,19:7,43:7'),
  (8,'1:12,1:13,19:8,43:8'),
  (9,'1:14,1:15,19:9,43:9'),
  (10,'1:16,1:17,19:10,43:10'),
  (11,'1:18,1:19,19:11,43:11'),
  (12,'1:20,1:21,19:12,43:12'),
  (13,'1:22,1:23,19:13,43:13'),
  (14,'1:24,1:25,19:14,43:14'),
  (15,'1:26,1:27,19:15,43:15'),
  (16,'1:28,1:29,19:16,43:16'),
  (17,'1:30,1:31,19:17,43:17'),
  (18,'1:32,1:33,19:18,43:18'),
  (19,'1:34,1:35,19:19,43:19'),
  (20,'1:36,1:37,19:20,43:20'),
  (21,'1:38,1:39,19:21,43:21'),
  (22,'1:40,1:41,19:22,40:1'),
  (23,'1:42,1:43,19:23,40:2'),
  (24,'1:44,1:45,19:24,40:3'),
  (25,'1:46,1:47,19:25,40:4'),
  (26,'1:48,1:49,19:26,40:5'),
  (27,'1:50,19:27,40:6'),
  (28,'2:1,2:2,19:28,40:7'),
  (29,'2:3,2:4,19:29,40:8'),
  (30,'2:5,2:6,19:30,40:9'),
  (31,'2:7,2:8,19:31,40:10'),
  (32,'2:9,2:10,19:32,40:11'),
  (33,'2:11,2:12,19:33,40:12'),
  (34,'2:13,2:14,19:34,40:13'),
  (35,'2:15,2:16,19:35,40:14'),
  (36,'2:17,2:18,19:36,40:15'),
  (37,'2:19,2:20,19:37,40:16'),
  (38,'2:21,2:22,19:38,40:17'),
  (39,'2:23,2:24,19:39,40:18'),
  (40,'2:25,2:26,19:40,40:19'),
  (41,'2:27,2:28,19:41,40:20'),
  (42,'2:29,2:30,19:42,40:21'),
  (43,'2:31,2:32,19:43,40:22'),
  (44,'2:33,2:34,19:44,40:23'),
  (45,'2:35,2:36,19:45,40:24'),
  (46,'2:37,2:38,19:46,40:25'),
  (47,'2:39,2:40,19:47,40:26'),
  (48,'3:1,3:2,19:48,40:27'),
  (49,'3:3,3:4,19:49,40:28'),
  (50,'3:5,3:6,19:50,41:1'),
  (51,'3:7,3:8,19:51,41:2'),
  (52,'3:9,3:10,19:52,41:3'),
  (53,'3:11,3:12,19:53,41:4'),
  (54,'3:13,3:14,19:54,41:5'),
  (55,'3:15,3:16,19:55,41:6'),
  (56,'3:17,3:18,19:56,41:7'),
  (57,'3:19,3:20,19:57,41:8'),
  (58,'3:21,3:22,19:58,41:9'),
  (59,'3:23,3:24,19:59,41:10'),
  (60,'3:25,3:26,19:60,41:11'),
  (61,'3:27,19:61,41:12'),
  (62,'4:1,4:2,19:62,41:13'),
  (63,'4:3,4:4,19:63,41:14'),
  (64,'4:5,4:6,19:64,41:15'),
  (65,'4:7,19:65,41:16'),
  (66,'4:8,4:9,19:66'),
  (67,'4:10,4:11,19:67'),
  (68,'4:12,4:13,19:68'),
  (69,'4:14,4:15,19:69'),
  (70,'4:16,4:17,19:70'),
  (71,'4:18,4:19,19:71'),
  (72,'4:20,4:21,19:72'),
  (73,'4:22,4:23,19:73'),
  (74,'4:24,4:25,19:74'),
  (75,'4:26,4:27,19:75'),
  (76,'4:28,4:29,19:76'),
  (77,'4:30,4:31,19:77'),
  (78,'4:32,4:33,19:78'),
  (79,'4:34,4:35,4:36,19:79'),
  (80,'5:1,5:2,5:3,19:80'),
  (81,'5:4,5:5,5:6,19:81'),
  (82,'5:7,5:8,5:9,19:82'),
  (83,'5:10,5:11,5:12,19:83'),
  (84,'5:13,5:14,5:15,19:84'),
  (85,'5:16,5:17,5:18,19:85'),
  (86,'5:19,5:20,5:21,19:86'),
  (87,'5:22,5:23,5:24,19:87'),
  (88,'5:25,5:26,5:27,19:88'),
  (89,'5:28,19:89'),
  (90,'5:29,5:30,5:31,19:90'),
  (91,'5:32,19:91'),
  (92,'5:33,5:34,19:92'),
  (93,'6:1,6:2,19:93'),
  (94,'6:3,6:4,19:94'),
  (95,'6:5,6:6,19:95'),
  (96,'6:7,6:8,19:96'),
  (97,'6:9,6:10,19:97'),
  (98,'6:11,6:12,19:98'),
  (99,'6:13,6:14,19:99'),
  (100,'6:15,6:16,19:100'),
  (101,'6:17,6:18,19:101'),
  (102,'6:19,6:20,19:102'),
  (103,'6:21,6:22,19:103'),
  (104,'6:23,6:24,19:104'),
  (105,'7:1,7:2,19:105'),
  (106,'7:3,7:4,19:106'),
  (107,'7:5,7:6,19:107'),
  (108,'7:7,7:8,19:108'),
  (109,'7:9,19:109'),
  (110,'7:10,7:11,19:110'),
  (111,'7:12,7:13,19:111'),
  (112,'7:14,7:15,19:112'),
  (113,'7:16,7:17,19:113'),
  (114,'7:18,7:19,19:114'),
  (115,'7:20,7:21,19:115'),
  (116,'8:1,8:2,19:116'),
  (117,'8:3,8:4,19:117'),
  (118,'9:1,9:2,9:3,19:118'),
  (119,'19:119'),
  (120,'9:4,9:5,9:6,19:120'),
  (121,'9:7,9:8,19:121'),
  (122,'9:9,9:10,19:122'),
  (123,'13:1,13:2,19:123'),
  (124,'9:11,9:12,19:124'),
  (125,'9:13,9:14,19:125'),
  (126,'13:3,13:4,19:126'),
  (127,'9:15,9:16,19:127'),
  (128,'9:17,19:128'),
  (129,'9:18,13:5,19:129'),
  (130,'13:6,19:130'),
  (131,'9:19,9:20,19:131'),
  (132,'9:21,9:22,19:132'),
  (133,'9:23,9:24,19:133'),
  (134,'13:7,13:8,19:134'),
  (135,'13:9,9:25,19:135'),
  (136,'9:26,19:136'),
  (137,'9:27,9:28,19:137'),
  (138,'9:29,9:30,19:138'),
  (139,'9:31,13:10,19:139'),
  (140,'10:1,10:2,19:140'),
  (141,'10:3,10:4,19:141'),
  (142,'10:5,13:11,19:142'),
  (143,'13:12,19:143'),
  (144,'10:6,13:13,19:144'),
  (145,'13:14,19:145'),
  (146,'13:15,19:146'),
  (147,'13:16,19:147,19:148'),
  (148,'10:7,13:17,19:149'),
  (149,'10:8,19:150,21:1'),
  (150,'13:18,21:2'),
  (151,'10:9,21:3,21:4'),
  (152,'10:10,21:5'),
  (153,'13:19,21:6,21:7'),
  (154,'10:11,21:8'),
  (155,'10:12,21:9,21:10'),
  (156,'13:20,21:11'),
  (157,'10:13,21:12,22:1'),
  (158,'10:14,22:2'),
  (159,'10:15,22:3,22:4'),
  (160,'10:16,22:5'),
  (161,'10:17,22:6'),
  (162,'10:18,22:7,22:8'),
  (163,'10:19,18:1,18:2'),
  (164,'10:20,18:3'),
  (165,'10:21,18:4,18:5'),
  (166,'10:22,18:6'),
  (167,'10:23,18:7,18:8'),
  (168,'10:24,13:21,18:9'),
  (169,'13:22,18:10,18:11'),
  (170,'13:23,13:24,18:12'),
  (171,'13:25,18:13,18:14'),
  (172,'13:26,18:15'),
  (173,'13:27,18:16,18:17'),
  (174,'13:28,18:18'),
  (175,'13:29,18:19,18:20'),
  (176,'11:1,18:21,18:22'),
  (177,'11:2,14:1,18:23'),
  (178,'11:3,18:24,18:25'),
  (179,'11:4,11:5,18:26'),
  (180,'14:2,18:27,18:28'),
  (181,'11:6,14:3,18:29'),
  (182,'14:4,18:30,18:31'),
  (183,'11:7,18:32,18:33'),
  (184,'11:8,18:34'),
  (185,'14:5,18:35,18:36'),
  (186,'14:6,18:37'),
  (187,'14:7,11:9,18:38'),
  (188,'14:8,18:39,18:40'),
  (189,'11:10,14:9,18:41'),
  (190,'11:11,18:42,20:1'),
  (191,'11:12,14:10,20:2'),
  (192,'14:11,20:3,20:4'),
  (193,'11:13,11:14,20:5'),
  (194,'14:12,20:6,20:7'),
  (195,'11:15,20:8'),
  (196,'14:13,20:9,20:10'),
  (197,'14:14,20:11'),
  (198,'14:15,20:12,20:13'),
  (199,'14:16,20:14'),
  (200,'11:16,20:15,20:16'),
  (201,'14:17,20:17'),
  (202,'11:17,20:18,20:19'),
  (203,'11:18,20:20'),
  (204,'11:19,20:21,20:22'),
  (205,'11:20,20:23'),
  (206,'11:21,20:24,20:25'),
  (207,'11:22,14:18,20:26'),
  (208,'14:19,20:27,20:28'),
  (209,'14:20,20:29'),
  (210,'14:21,20:30,20:31'),
  (211,'12:1,12:2,42:1'),
  (212,'12:3,12:4,42:2'),
  (213,'12:5,12:6,42:3'),
  (214,'12:7,12:8,42:4'),
  (215,'14:22,12:9,42:5'),
  (216,'12:10,12:11,14:23,42:6'),
  (217,'12:12,14:24,12:13,42:7'),
  (218,'12:14,14:25,42:8'),
  (219,'14:26,32:1,42:9'),
  (220,'32:2,32:3,42:10'),
  (221,'32:4,30:1,42:11'),
  (222,'30:2,30:3,42:12'),
  (223,'30:4,30:5,42:13'),
  (224,'30:6,30:7,42:14'),
  (225,'30:8,30:9,42:15'),
  (226,'28:1,28:2,42:16'),
  (227,'28:3,28:4,42:17'),
  (228,'28:5,28:6,42:18'),
  (229,'12:15,14:27,42:19'),
  (230,'23:1,23:2,42:20'),
  (231,'23:3,23:4,42:21'),
  (232,'23:5,23:6,42:22'),
  (233,'28:7,28:8,42:23'),
  (234,'28:9,28:10,42:24'),
  (235,'28:11,28:12,44:1'),
  (236,'28:13,28:14,44:2'),
  (237,'12:16,14:28,44:3'),
  (238,'23:7,23:8,23:9,44:4'),
  (239,'23:10,23:11,44:5'),
  (240,'23:12,12:17,44:6'),
  (241,'33:1,33:2,44:7'),
  (242,'33:3,33:4,44:8'),
  (243,'33:5,33:6,44:9'),
  (244,'33:7,23:13,44:10'),
  (245,'23:14,23:15,44:11'),
  (246,'23:16,23:17,44:12'),
  (247,'23:18,23:19,44:13'),
  (248,'23:20,23:21,44:14'),
  (249,'23:22,23:23,44:15'),
  (250,'23:24,23:25,44:16'),
  (251,'23:26,23:27,44:17'),
  (252,'23:28,23:29,44:18'),
  (253,'23:30,23:31,44:19'),
  (254,'23:32,23:33,44:20'),
  (255,'23:34,23:35,44:21'),
  (256,'12:18,14:29,14:30,44:22'),
  (257,'14:31,23:36,44:23'),
  (258,'12:19,23:37,44:24'),
  (259,'12:20,14:32,44:25'),
  (260,'23:38,23:39,44:26'),
  (261,'12:21,14:33,44:27'),
  (262,'12:22,14:34,36:1,44:28'),
  (263,'36:2,36:3,45:1'),
  (264,'12:23,14:35,45:2'),
  (265,'34:1,34:2,45:3'),
  (266,'34:3,35:1,45:4'),
  (267,'35:2,35:3,45:5'),
  (268,'24:1,24:2,45:6'),
  (269,'24:3,24:4,45:7'),
  (270,'24:5,24:6,45:8'),
  (271,'24:7,24:8,45:9'),
  (272,'24:9,24:10,45:10'),
  (273,'24:11,24:12,45:11'),
  (274,'24:13,24:14,45:12'),
  (275,'24:15,24:16,24:17,45:13'),
  (276,'24:18,24:19,45:14'),
  (277,'12:24,24:20,24:21,45:15'),
  (278,'24:22,24:23,24:24,45:16'),
  (279,'24:25,24:26,46:1,46:2'),
  (280,'24:27,24:28,46:3,46:4'),
  (281,'24:29,27:1,46:5,46:6'),
  (282,'27:2,46:7,46:8'),
  (283,'27:3,26:1,46:9,46:10'),
  (284,'26:2,26:3,46:11'),
  (285,'26:4,26:5,46:12'),
  (286,'26:6,24:30,46:13'),
  (287,'24:31,24:32,46:14'),
  (288,'24:33,24:34,46:15'),
  (289,'24:35,24:36,46:16'),
  (290,'24:37,24:38,47:1'),
  (291,'12:25,24:39,47:2,47:3'),
  (292,'14:36,24:40,47:4,47:5'),
  (293,'25:1,25:2,47:6,47:7'),
  (294,'25:3,25:4,25:5,47:8'),
  (295,'31:1,24:41,47:9,47:10'),
  (296,'24:42,24:43,24:44,47:11'),
  (297,'24:45,24:46,24:47,47:12'),
  (298,'24:48,24:49,24:50,47:13'),
  (299,'24:51,48:1,48:2'),
  (300,'24:52,26:7,48:3,48:4'),
  (301,'26:8,26:9,48:5,48:6'),
  (302,'26:10,26:11,49:1,49:2'),
  (303,'26:12,26:13,49:3,49:4'),
  (304,'26:14,26:15,49:5,49:6'),
  (305,'26:16,50:1,50:2'),
  (306,'26:17,26:18,50:3,50:4'),
  (307,'26:19,26:20,51:1,51:2'),
  (308,'26:21,26:22,51:3,51:4'),
  (309,'26:23,52:1,52:2'),
  (310,'26:24,26:25,52:3,52:4'),
  (311,'26:26,26:27,52:5'),
  (312,'26:28,26:29,53:1,53:2'),
  (313,'26:30,26:31,53:3'),
  (314,'26:32,26:33,54:1,54:2'),
  (315,'26:34,26:35,54:3,54:4'),
  (316,'26:36,26:37,54:5,54:6'),
  (317,'26:38,26:39,55:1,55:2'),
  (318,'26:40,55:3,55:4'),
  (319,'26:41,26:42,56:1'),
  (320,'26:43,26:44,56:2,56:3'),
  (321,'26:45,26:46,26:47,57:1'),
  (322,'26:48,27:4,58:1,58:2'),
  (323,'27:5,27:6,58:3,58:4'),
  (324,'27:7,27:8,58:5,58:6'),
  (325,'27:9,27:10,58:7,58:8'),
  (326,'27:11,58:9,58:10'),
  (327,'27:12,58:11,58:12'),
  (328,'23:40,23:41,58:13'),
  (329,'23:42,23:43,23:44,59:1'),
  (330,'23:45,23:46,59:2,59:3'),
  (331,'23:47,23:48,59:4,59:5'),
  (332,'23:49,23:50,23:51,60:1'),
  (333,'23:52,23:53,60:2,60:3'),
  (334,'23:54,23:55,60:4,60:5'),
  (335,'15:1,15:2,61:1'),
  (336,'15:3,15:4,61:2,61:3'),
  (337,'37:1,15:5,38:1,62:1'),
  (338,'38:2,38:3,62:2'),
  (339,'38:4,37:2,62:3'),
  (340,'15:6,38:5,62:4'),
  (341,'38:6,38:7,62:5'),
  (342,'38:8,38:9,38:10,63:1'),
  (343,'38:11,38:12,38:13,64:1'),
  (344,'38:14,17:1,17:2,65:1'),
  (345,'17:3,17:4,17:5,66:1'),
  (346,'17:6,17:7,66:2'),
  (347,'17:8,17:9,66:3'),
  (348,'17:10,15:7,66:4'),
  (349,'15:8,15:9,66:5'),
  (350,'15:10,16:1,66:6'),
  (351,'16:2,16:3,66:7'),
  (352,'16:4,16:5,66:8'),
  (353,'16:6,16:7,66:9'),
  (354,'16:8,16:9,66:10'),
  (355,'16:10,16:11,66:11'),
  (356,'16:12,16:13,66:12'),
  (357,'23:56,23:57,66:13'),
  (358,'23:58,23:59,66:14'),
  (359,'23:60,23:61,23:62,66:15'),
  (360,'23:63,23:64,66:16'),
  (361,'23:65,23:66,66:17'),
  (362,'29:1,29:2,66:18'),
  (363,'29:3,39:1,66:19'),
  (364,'39:2,39:3,66:20'),
  (365,'39:4,66:21,66:22')
 ) as d(stage_number,chapter_ids)
 cross join lateral unnest(string_to_array(d.chapter_ids,',')) with ordinality as s(chapter_id,slot);

do $verify$
begin
 if (select count(*) from lab_cup.reading_cohort_plan)<>1189
  or (select count(distinct stage_number) from lab_cup.reading_cohort_plan)<>365
 then raise exception 'Roteiro histórico incompleto'; end if;
end;
$verify$;

create table lab_cup.reading_cohort_chapter_sessions (
 cohort_id uuid not null,
 reader_id uuid not null,
 stage_number smallint not null,
 slot smallint not null,
 plan_id text not null,
 started_at timestamptz not null,
 eligible_at timestamptz not null check(eligible_at>=started_at+interval '30 seconds'),
 confirmed_at timestamptz check(confirmed_at>=eligible_at),
 primary key (cohort_id,reader_id,stage_number,slot),
 foreign key (cohort_id,reader_id) references lab_cup.reading_cohort_enrollments(cohort_id,reader_id) on delete cascade,
 foreign key (plan_id,stage_number,slot) references lab_cup.reading_cohort_plan(plan_id,stage_number,slot)
);
alter table lab_cup.reading_cohort_chapter_sessions enable row level security;
revoke all on lab_cup.reading_cohort_chapter_sessions from public,anon,authenticated;

-- Persist personal base XP and cohort bonus separately. No current global
-- ranking or legacy personal XP table reads these scores yet.
create table lab_cup.reading_cohort_stage_awards (
 cohort_id uuid not null,
 reader_id uuid not null,
 stage_number smallint not null check(stage_number between 1 and 365),
 completed_at timestamptz not null,
 personal_base_xp smallint not null check(personal_base_xp between 0 and 40),
 cohort_bonus_xp smallint not null check(cohort_bonus_xp between 0 and 200 and (stage_number=365 or cohort_bonus_xp=0)),
 primary key (cohort_id,reader_id,stage_number),
 foreign key (cohort_id,reader_id) references lab_cup.reading_cohort_enrollments(cohort_id,reader_id) on delete cascade
);
alter table lab_cup.reading_cohort_stage_awards enable row level security;
revoke all on lab_cup.reading_cohort_stage_awards from public,anon,authenticated;

-- Private, called only by SECURITY DEFINER wrappers with a server-owned clock.
-- The non-exposed clock override exists so disposable Postgres can test 365
-- days without waiting or editing state; clients cannot invoke it.
create function lab_cup.reading_cohort_chapter_step(
 p_cohort uuid,p_stage int,p_chapter text,p_action text,p_test_at timestamptz
) returns jsonb language plpgsql security invoker set search_path='' as $step$
declare
 caller uuid:=auth.uid();
 v_at timestamptz;
 entry lab_cup.reading_cohort_enrollments%rowtype;
 cohort lab_cup.reading_cohorts%rowtype;
 target lab_cup.reading_cohort_plan%rowtype;
 session lab_cup.reading_cohort_chapter_sessions%rowtype;
 unlock_at timestamptz;
 next_slot int;
 chapters_required int;
 minimum_seconds int;
 base_xp int:=0;
 bonus_xp int:=0;
 response jsonb;
begin
 if not lab_cup.group_reader_available(caller) then
  raise exception using errcode='42501',message='Entre na sua conta para continuar.';
 end if;
 if not exists(select from lab_cup.reading_cohort_reader_release where singleton and enabled) then
  return jsonb_build_object('code','reader_disabled');
 end if;
 if p_stage is null or p_stage not between 1 and 365 or p_chapter is null
   or p_chapter !~ '^[0-9]{1,2}:[0-9]{1,3}$'
   or p_action is null or p_action not in ('begin','confirm') then
  return jsonb_build_object('code','invalid_reference');
 end if;
 if not exists(select from lab_cup.reading_cohort_enrollments e
    where e.cohort_id=p_cohort and e.reader_id=caller) then
  return jsonb_build_object('code','enrollment_required');
 end if;

 perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(caller::text,42027));
 v_at:=coalesce(p_test_at,clock_timestamp());
 response:=lab_cup.reading_cohort_resolve(p_cohort,caller,v_at);
 select * into entry from lab_cup.reading_cohort_enrollments
   where cohort_id=p_cohort and reader_id=caller for update;
 if not found then return jsonb_build_object('code','enrollment_required'); end if;
 select * into cohort from lab_cup.reading_cohorts where id=p_cohort for update;
 select * into target from lab_cup.reading_cohort_plan
   where plan_id=cohort.plan_id and stage_number=p_stage and chapter_id=p_chapter;
 if not found then return jsonb_build_object('code','chapter_not_in_stage','enrollment',response); end if;
 select * into session from lab_cup.reading_cohort_chapter_sessions s
   where s.cohort_id=p_cohort and s.reader_id=caller and s.stage_number=p_stage and s.slot=target.slot;
 if session.confirmed_at is not null then
   return jsonb_build_object('code','already_confirmed','enrollment',response,
     'earned_personal_base_xp',0,'earned_cohort_xp',0);
 end if;
 if entry.participation<>'active' then
   return jsonb_build_object('code','enrollment_terminal','enrollment',response);
 end if;
 if p_stage<>entry.stage_number or v_at<entry.stage_activated_at then
   if p_stage=entry.stage_number+1 and entry.stage_completed_at is not null then
     unlock_at:=greatest(entry.stage_activated_at+interval '24 hours',entry.stage_completed_at);
   end if;
   return jsonb_build_object('code','stage_locked','eligible_at',unlock_at,'enrollment',response);
 end if;
 select count(*)+1 into next_slot from lab_cup.reading_cohort_chapter_sessions s
  where s.cohort_id=p_cohort and s.reader_id=caller and s.stage_number=p_stage and s.confirmed_at is not null;
 if next_slot<>target.slot then
   return jsonb_build_object('code','chapter_out_of_order','enrollment',response);
 end if;
 if p_action='begin' then
   if session.started_at is null then
    minimum_seconds:=public.lab_chapter_minimum_read_seconds(p_chapter);
    insert into lab_cup.reading_cohort_chapter_sessions(cohort_id,reader_id,stage_number,slot,plan_id,started_at,eligible_at)
     values(p_cohort,caller,p_stage,target.slot,cohort.plan_id,v_at,v_at+minimum_seconds*interval '1 second')
     returning * into session;
   end if;
   return jsonb_build_object('code','reading_open','eligible_at',session.eligible_at,
    'chapter_id',p_chapter,'stage',p_stage,'enrollment',lab_cup.reading_cohort_enrollment_json(p_cohort,caller));
 end if;
 if session.started_at is null then
   return jsonb_build_object('code','open_chapter_first','enrollment',response);
 end if;
 if v_at<session.eligible_at then
   return jsonb_build_object('code','reading_too_fast','eligible_at',session.eligible_at,'enrollment',response);
 end if;

 update lab_cup.reading_cohort_chapter_sessions set confirmed_at=v_at where cohort_id=p_cohort
  and reader_id=caller and stage_number=p_stage and slot=target.slot and confirmed_at is null;
 select count(*) into chapters_required from lab_cup.reading_cohort_plan p
  where p.plan_id=cohort.plan_id and p.stage_number=p_stage;
 if target.slot=chapters_required then
   base_xp:=greatest(0,10*chapters_required-case
     when v_at<=entry.stage_activated_at+interval '24 hours' then 0
     when v_at<=entry.stage_activated_at+interval '27 hours' then 3 else 6 end);
   if p_stage=365 then
    -- Defensive double-check: partial or missing history cannot earn a Bible completion.
    if (select count(*) from lab_cup.reading_cohort_stage_awards a
       where a.cohort_id=p_cohort and a.reader_id=caller)<>364
      or (select count(*) from lab_cup.reading_cohort_chapter_sessions s
       where s.cohort_id=p_cohort and s.reader_id=caller and s.confirmed_at is not null)<>1189
    then raise exception 'Histórico incompleto para concluir a Bíblia.'; end if;
    select completion_cohort_xp into bonus_xp from lab_cup.reading_cohort_reader_release where singleton;
   end if;
   insert into lab_cup.reading_cohort_stage_awards(cohort_id,reader_id,stage_number,completed_at,personal_base_xp,cohort_bonus_xp)
     values(p_cohort,caller,p_stage,v_at,base_xp,bonus_xp);
   update lab_cup.reading_cohort_enrollments
     set completed_stages=p_stage,stage_completed_at=v_at,cohort_xp=cohort_xp+base_xp+bonus_xp,
         participation=case when p_stage=365 then 'completed' else 'active' end,
         ended_at=case when p_stage=365 then v_at else null end
     where cohort_id=p_cohort and reader_id=caller;
   if p_stage=365 then
    update lab_cup.reading_cohorts c set closed_at=v_at,outcome='completed'
    where c.id=p_cohort and c.closed_at is null and not exists (select from lab_cup.reading_cohort_enrollments e
      where e.cohort_id=p_cohort and e.participation='active');
   end if;
 end if;
 return jsonb_build_object('code','confirmed','earned_personal_base_xp',base_xp,
   'earned_cohort_xp',base_xp+bonus_xp,'enrollment',lab_cup.reading_cohort_enrollment_json(p_cohort,caller));
end;
$step$;
revoke all on function lab_cup.reading_cohort_chapter_step(uuid,int,text,text,timestamptz)
 from public,anon,authenticated;

create function public.lab_reading_cohort_begin_chapter(p_cohort_id uuid,p_stage int,p_chapter_id text)
 returns jsonb language sql security definer set search_path='' as $fn$
 select lab_cup.reading_cohort_chapter_step(p_cohort_id,p_stage,p_chapter_id,'begin',null);
$fn$;
revoke all on function public.lab_reading_cohort_begin_chapter(uuid,int,text) from public,anon;
grant execute on function public.lab_reading_cohort_begin_chapter(uuid,int,text) to authenticated;

create function public.lab_reading_cohort_confirm_chapter(p_cohort_id uuid,p_stage int,p_chapter_id text)
 returns jsonb language sql security definer set search_path='' as $fn$
 select lab_cup.reading_cohort_chapter_step(p_cohort_id,p_stage,p_chapter_id,'confirm',null);
$fn$;
revoke all on function public.lab_reading_cohort_confirm_chapter(uuid,int,text) from public,anon;
grant execute on function public.lab_reading_cohort_confirm_chapter(uuid,int,text) to authenticated;

-- One source of truth for a signed-in reader: sync the SQL clock, then return
-- the exact next chapter or its next-stage unlock. Never disclose peer rows.
create function public.lab_reading_cohort_reader_state(p_cohort_id uuid)
 returns jsonb language plpgsql security definer set search_path='' as $fn$
declare
 caller uuid:=auth.uid();
 v_at timestamptz;
 entry lab_cup.reading_cohort_enrollments%rowtype;
 snapshot jsonb;
 eligible timestamptz;
 next_chapter text;
 current_slot int;
 reader_month date;
 remaining_lives int;
begin
 if not lab_cup.group_reader_available(caller) then
  raise exception using errcode='42501',message='Entre na sua conta para continuar.';
 end if;
 if not exists(select from lab_cup.reading_cohort_reader_release where singleton and enabled) then
  return jsonb_build_object('code','reader_disabled');
 end if;
 if not exists(select from lab_cup.reading_cohort_enrollments r where r.cohort_id=p_cohort_id and r.reader_id=caller) then
  return jsonb_build_object('code','enrollment_required');
 end if;
 perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(caller::text,42027));
 v_at:=clock_timestamp();
 snapshot:=lab_cup.reading_cohort_resolve(p_cohort_id,caller,v_at);
 select * into entry from lab_cup.reading_cohort_enrollments where cohort_id=p_cohort_id and reader_id=caller;
 if not found then return jsonb_build_object('code','enrollment_required'); end if;
 if entry.participation<>'active' then return jsonb_build_object('code','enrollment_terminal','enrollment',snapshot); end if;
 if entry.stage_completed_at is not null then
  eligible:=greatest(entry.stage_activated_at+interval '24 hours',entry.stage_completed_at);
  return jsonb_build_object('code','stage_wait','eligible_at',eligible,'enrollment',snapshot);
 end if;
 select count(*)+1 into current_slot from lab_cup.reading_cohort_chapter_sessions s
 where s.cohort_id=p_cohort_id and s.reader_id=caller and s.stage_number=entry.stage_number and s.confirmed_at is not null;
 select p.chapter_id,s.eligible_at into next_chapter,eligible
 from lab_cup.reading_cohort_plan p join lab_cup.reading_cohorts c on c.plan_id=p.plan_id and c.id=p_cohort_id
 left join lab_cup.reading_cohort_chapter_sessions s
  on s.cohort_id=c.id and s.reader_id=caller and s.stage_number=p.stage_number and s.slot=p.slot
 where p.stage_number=entry.stage_number and p.slot=current_slot;
 reader_month:=date_trunc('month',(least(v_at,entry.stage_activated_at+interval '30 hours')) at time zone 'America/Sao_Paulo')::date;
 select greatest(0,3-count(*)) into remaining_lives from lab_cup.reading_cohort_life_debits
 where reader_id=caller and incident_month=reader_month;
 return jsonb_build_object('code','ready','next_chapter_id',next_chapter,'eligible_at',eligible,
  'remaining_lives',remaining_lives,'life_month',reader_month,'enrollment',snapshot,'server_at',v_at);
end;
$fn$;
revoke all on function public.lab_reading_cohort_reader_state(uuid) from public,anon;
grant execute on function public.lab_reading_cohort_reader_state(uuid) to authenticated;

commit;
