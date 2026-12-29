// @vitest-environment jsdom
import {afterEach,expect,it} from "vitest";
import {captureCupInvite,currentCupInvite,finishCupInvite} from "../src/features/cup";
import {inviteTarget,savedCohortTarget,saveCohortTarget,parseCohortTarget} from "../src/features/cohort-invite-target";
import {readingGroupInviteLinks} from "../src/features/reading-group-invite";
const token="1678b876-4b08-49d0-9490-48a125bcf472";
const target={groupId:"1678b876-4b08-49d0-9490-48a125bcf473",cohortId:"1678b876-4b08-49d0-9490-48a125bcf474"};
afterEach(()=>{localStorage.clear();sessionStorage.clear();history.replaceState(null,"","/")});
it("preserves an exact cohort target through invite capture and scopes it to the accepting account",()=>{
 const {url}=readingGroupInviteLinks(location.origin,token,"GC","Turma",target);
 history.replaceState(null,"",url);captureCupInvite();
 expect(location.hash).toBe("");expect(currentCupInvite()).toBe(token);expect(inviteTarget(token)).toEqual(target);
 saveCohortTarget("account-a",inviteTarget(token));finishCupInvite(token);
 expect(inviteTarget(token)).toBeUndefined();expect(savedCohortTarget("account-a")).toEqual(target);
 expect(savedCohortTarget("account-b")).toBeUndefined();saveCohortTarget("account-a");expect(savedCohortTarget("account-a")).toBeUndefined();
});
it("does not accept malformed target parameters and keeps ordinary invitation links working",()=>{
 expect(parseCohortTarget({groupId:"not-a-uuid",cohortId:target.cohortId})).toBeUndefined();
 const {url}=readingGroupInviteLinks(location.origin,token,"GC");
 history.replaceState(null,"",url);captureCupInvite();expect(currentCupInvite()).toBe(token);expect(inviteTarget(token)).toBeUndefined();
});
