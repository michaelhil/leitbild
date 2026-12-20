import{test,expect}from'bun:test'
import { builtinScene } from '../src/scenes/definitions.ts'
import { compileScene } from '../src/core/scenes/compile.ts'
import{processPlantPlugin}from'../src/plugins/process-plant/plugin.ts'
import{electricGridPlugin}from'../src/plugins/electric-grid/plugin.ts'
import{weatherPlugin}from'../src/plugins/weather/plugin.ts'
import{physicalLayoutPlugin}from'../src/plugins/physical-layout/plugin.ts'
import{createDirectRoutingAdapter}from'../src/routing/direct-adapter.ts'
import{physicalLayoutDataSchema}from'../src/plugins/physical-layout/model.ts'
import{physicalSceneShapeHash}from'../src/plugins/physical-layout/source-validation.ts'
import{compileRetainedPhysicalSource}from'../src/plugins/physical-layout/source-compile.ts'
const run=await compileScene(builtinScene('halden-normal-operation'),[processPlantPlugin,electricGridPlugin,weatherPlugin,physicalLayoutPlugin],{routing:createDirectRoutingAdapter()})
const data=()=>physicalLayoutDataSchema.parse(structuredClone(run.initialObjects.find(object=>object.id==='layout-halden-1')!.pluginData))
test('the once-validated source path preserves current geometry identity and refuses wrong shape or revision',async()=>{
 const value=data(),scene=await compileRetainedPhysicalSource(value);expect(await physicalSceneShapeHash(scene.objects)).toBe(value.physicalApplicability.geometryDigest)
 const wrong=data();wrong.physicalApplicability.geometryDigest='f'.repeat(64);await expect(compileRetainedPhysicalSource(wrong)).rejects.toThrow('retained Design digest mismatch')
 const retired=data();retired.design.revision='pwr-full-unit-20261030-r9';await expect(compileRetainedPhysicalSource(retired)).rejects.toThrow('Unsupported physical Design Revision')
 const malformed=data();malformed.source.elements[0]!.pose.position[0]=NaN;await expect(compileRetainedPhysicalSource(malformed)).rejects.toThrow()
})
