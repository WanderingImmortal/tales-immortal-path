import assert from 'node:assert/strict';
import { test } from 'node:test';
import data from './atlas.json' with { type:'json' };
import { DEFAULT_FILTERS, emptyFocus, makeModel, project } from './model.mjs';
import { historyView } from './history.mjs';
import { emptyWork, portableWork, propose, readWork, workingBrief, workingView } from './working.mjs';
import { bucket, overlay, workshop } from './workshop.mjs';

const model = makeModel(data);
const filters = { ...DEFAULT_FILTERS, region:'all', authority:'all', knowledge:'all' };
const person = 'person.flame-emperor', garden = 'event.garden-walk', era = 'era.dao-wars';
const local = { id:'local.clerk', kind:'person', label:'Clerk', description:'', region:'place.heartlands', era };
const event = { ...local,id:'local.letter',kind:'event',label:'Missing letter' };
const bond = { id:'bond.warning',subject:local.id,target:person,label:'Warns',description:'Via the river',directed:true };
const idea = { id:'idea.letter',text:'Whose seal?',status:'Parked',attachments:[bond.id,garden] };

function build(...records) {
    const work = emptyWork();
    for (const row of records) {
        work[bucket(row.id)].push({ ...row,basis:workshop(model,work,filters).basis(row) });
    }
    return readWork(JSON.stringify(work),model);
}
const brief = (view,ids) => workingBrief(model,view,emptyFocus(),ids,'discuss',true);

test('version 1 upgrades in memory, preserves chronology and round trips a complete version 2 workspace', () => {
    const old = propose(model,emptyWork(),garden,'in',era);
    const v1 = { format:old.format,version:1,layouts:[{scope:era,event:garden,x:42,y:10}],proposals:old.proposals };
    const migrated = readWork(JSON.stringify(v1),model);
    assert.deepEqual(migrated,{ ...old,layouts:v1.layouts });
    const work = { ...build(local,event,bond,idea),layouts:migrated.layouts,proposals:migrated.proposals };
    const backup = portableWork(workingView(model,filters,work),work);
    assert.deepEqual(readWork(JSON.stringify(backup),model),work);
    for (const patch of [{version:1},{version:78},{entities:[...work.entities,work.entities[0]]},
        {relationships:null},{ideas:[{...work.ideas[0],approved:true}]},
        ...[{kind:'__proto__'},{kind:'person\n'},{id:person},{label:'  '},{label:1},{region:person},{era:[]}]
            .map(change => ({entities:[{ ...work.entities[0],...change }]})),
        ...[{target:bond.id},{target:local.id},{directed:0},{label:''},{subject:'<a>'}]
            .map(change => ({relationships:[{ ...work.relationships[0],...change }]})),
        ...[{text:' '},{text:'a'.repeat(20001)},{attachments:[person,person]},{attachments:[idea.id]},{status:'Approved'}]
            .map(change => ({ideas:[{ ...work.ideas[0],...change }]}))]) {
        assert.throws(() => readWork(JSON.stringify({ ...work,...patch }),model));
    }
});

test('a local graph can mix both endpoint types and keeps even resolved ideas outside the source index', () => {
    const copy = structuredClone(data);
    const work = build(local,event,bond,{...bond,id:'bond.pair',target:event.id,directed:false},
        {...bond,id:'bond.indexed',subject:garden}, {...idea,status:'Resolved'});
    const layer = workshop(model,work,filters);
    const graph = project(model,filters), projected = overlay(graph,layer,filters);
    assert.equal(projected.nodes.length,graph.nodes.length + 2);
    assert.equal(projected.edges.length,graph.edges.length + 3);
    assert.ok(projected.edges.find(e => e.id === 'bond.pair').qualifiers.symmetric);
    assert.deepEqual([...layer.members([idea.id])],[idea.id,bond.id,garden,local.id,person]);
    assert.deepEqual(layer.attached(bond.id),work.ideas);
    assert.equal(layer.warnings.size,0);
    assert.deepEqual(data,copy);
    assert.equal(model.entities.has(local.id),false);
    assert.equal(historyView(model,filters).events.has(event.id),false);
});

test('inbox resolves entity, region, era, status, sequence, relationship and selection filters', () => {
    const work = build(local,bond,idea,{...idea,id:'idea.general',attachments:[]},
        {...idea,id:'idea.history',attachments:['history.capital-turn','claim.siblings-phoenix']});
    const layer = workshop(model,work,filters);
    const match = (query,focus = []) => work.ideas.filter(row => layer.matches(row,query,focus)).map(row => row.id);
    assert.deepEqual(match({}),[idea.id,'idea.general','idea.history']);
    assert.deepEqual(match({entity:local.id,era,region:local.region,status:'Parked'}),[idea.id]);
    assert.deepEqual(match({focus:true},[bond.id]),[idea.id]);
    assert.deepEqual(match({focus:true},['person.phoenix-immortal']),['idea.history']);
    assert.deepEqual(match({entity:garden}),[idea.id,'idea.history']);
    assert.deepEqual(match({status:'Discarded'}),[]);
    assert.match(brief(workingView(model,filters,work),['idea.history']),/Indexed|Linked index entries/);
});

test('source reviews, redirects and missing endpoints remain inspectable and recoverable', () => {
    const work = build(local,bond,idea);
    const source = model.claimsByEntity.get(person)[0].evidence[0].source;
    const report = {findings:[{level:'review',sourceIds:[source]}]};
    assert.ok(workshop(model,work,filters,report).warnings.has(bond.id));
    const d = structuredClone(data);
    d.sources.find(s => s.id === source).revision = 'f'.repeat(40);
    assert.ok(workshop(makeModel(d),work,filters).warnings.has(bond.id));
    const previous = d.entities.find(e => e.id === person);
    previous.redirectTo = 'person.sword-immortal';
    const redirected = workshop(makeModel(d),work,filters);
    assert.equal(redirected.links.get(bond.id).target,previous.redirectTo);
    assert.match(redirected.warnings.get(bond.id).join(' '),/Redirected/);
    d.entities = d.entities.filter(e => e !== previous);
    d.claims = d.claims.filter(c => c.subject !== person && c.object.entity !== person);
    const changed = makeModel(d);
    const view = workingView(changed,filters,work);
    assert.match(view.layer.warnings.get(bond.id).join(' '),/Missing/);
    assert.deepEqual(readWork(JSON.stringify(portableWork(view,work)),changed),work);
});

test('joint briefs include only related work, conflicts, indexed gaps and citations', () => {
    let work = build(local,event,bond,idea,{...idea,id:'idea.other',attachments:[],text:'Unrelated'});
    work = propose(model,propose(model,work,event.id,'before',garden),garden,'before',event.id);
    const view = workingView(model,filters,work);
    assert.ok(view.events.has(event.id));
    assert.ok(!workingView(model,filters,work,null,false).events.has(event.id));
    const text = brief(view,[idea.id,event.id]);
    for (const value of ['Whose seal?','Via the river','Missing letter','Clerk','Flame Emperor','loops back',
        'Open questions','https://github.com','non-canonical']) assert.ok(text.includes(value),value);
    assert.doesNotMatch(text,/Unrelated/);
});

test('a filtered reference suppresses its whole local chain from the graph, inbox, brief and export', () => {
    for (const [restriction,subject,claim] of [[{knowledge:'public'},'person.demon-blood-clone','claim.clone-cult'],
        [{authority:'approved'},'event.first-cascade','claim.dustbone-second-sequence']]) {
        const records = [local,{...bond,subject,target:local.id},idea];
        if (model.claims.find(c => c.id === claim).object.entity) records.push({...idea,id:'idea.secret',attachments:[claim]});
        const work = build(...records);
        const limited = {...filters,...restriction};
        const view = workingView(model,limited,work);
        assert.equal(view.layer.links.has(bond.id),false);
        assert.equal(view.layer.records.has(idea.id),false);
        assert.deepEqual(portableWork(view,work).ideas,[]);
        assert.ok(!overlay(project(model,limited),view.layer,limited).edges.some(e => e.local));
        assert.doesNotMatch(brief(view,[bond.id,idea.id,'idea.secret']),/Whose seal|Via the river|Demon Blood Clone|First Cascade/);
    }
});
