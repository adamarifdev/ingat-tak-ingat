begin;
update iti.cosmetic_rules set wins=case id when 'eternal-cat' then 100 when 'phantom' then 150 end
where kind='back' and id in ('eternal-cat','phantom');
commit;
