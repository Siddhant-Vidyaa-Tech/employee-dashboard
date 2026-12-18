const mongoose = require("mongoose");
const schema = new mongoose.Schema({
  productionRecordId:{type:mongoose.Schema.Types.ObjectId,ref:"Production",required:true,immutable:true},
  revisionNumber:{type:Number,required:true,min:1,immutable:true},
  employeeRecordId:{type:mongoose.Schema.Types.ObjectId,ref:"Employee",required:true,immutable:true},
  assignmentId:{type:mongoose.Schema.Types.ObjectId,ref:"EmployeeAssignment",required:true,immutable:true},
  projectId:{type:mongoose.Schema.Types.ObjectId,ref:"Project",required:true,immutable:true},
  subProjectId:{type:mongoose.Schema.Types.ObjectId,ref:"SubProject",required:true,immutable:true},
  productionDate:{type:String,required:true,immutable:true,match:/^\d{4}-\d{2}-\d{2}$/},
  targetQuantity:{type:mongoose.Schema.Types.Decimal128,required:true,immutable:true},
  targetRevisionId:{type:mongoose.Schema.Types.ObjectId,ref:"EmployeeAssignment",required:true,immutable:true},
  submittedQuantity:{type:mongoose.Schema.Types.Decimal128,required:true,immutable:true,min:0},
  unitCode:{type:String,required:true,immutable:true}, employeeRemarks:{type:String,trim:true,maxlength:2000,immutable:true},
  submissionStatus:{type:String,required:true,enum:["Submitted"],immutable:true},
  submittedByUserId:{type:mongoose.Schema.Types.ObjectId,ref:"User",required:true,immutable:true},
  submittedAt:{type:Date,required:true,immutable:true}, revisionReason:{type:String,trim:true,maxlength:500,immutable:true},
},{timestamps:true,strict:true,collection:"productionrevisions",autoIndex:false,autoCreate:false});
schema.index({productionRecordId:1,revisionNumber:1},{unique:true,name:"production_revision_unique"});
module.exports=mongoose.models.ProductionRevision||mongoose.model("ProductionRevision",schema);
